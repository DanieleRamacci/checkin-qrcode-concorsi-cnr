import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ApiClient } from '../../core/api-client';
import { AuthService } from '../../core/auth.service';
import { PersonalAreaComponent } from './personal-area.component';

const SSO_TOKEN = 'eyJhbGciOiJSUzI1NiJ9.eyJpc3MiOiJodHRwczovL3Nzby50ZXN0In0.firma-completa-del-token';

function setup(access: Record<string, unknown>) {
  TestBed.configureTestingModule({
    imports: [PersonalAreaComponent],
    providers: [
      provideRouter([]),
      { provide: ApiClient, useValue: { get: () => of(access) } },
    ],
  });
  TestBed.inject(AuthService).user.set({
    authenticated: true,
    email: 'admin@cnr.it',
    display_name: 'Admin',
    roles: ['admin_globale'],
    capabilities: ['admin'],
    csrf_token: 'csrf-token',
    api_test_access: true,
  } as never);
  const fixture = TestBed.createComponent(PersonalAreaComponent);
  fixture.detectChanges();
  fixture.componentInstance.loadTestAccess();
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

const baseAccess = {
  base_url: 'https://test-checkin.concorsi.cnr.it/api/v1',
  cookie_name: 'sid',
  cookie_value: 'valore.firma',
  csrf_header: 'X-CSRF-Token',
  csrf_token: 'csrf-token',
  selezioni_online_url: 'https://cool-jconon.test.si.cnr.it',
};

describe('PersonalAreaComponent', () => {
  it('shows the whole SSO token, its claims and a ready test command', () => {
    const page = setup({
      ...baseAccess,
      oidc_access_token: SSO_TOKEN,
      oidc_expires_at: 4102444800,
      oidc_claims: { iss: 'https://sso.test.si.cnr.it/auth/realms/cnr', azp: 'selezioni', is_cnr_user: true },
    });

    expect(page.querySelector('[data-testid="sso-token"]')?.textContent?.trim()).toBe(SSO_TOKEN);
    const claims = page.querySelector('[data-testid="sso-claims"]')?.textContent ?? '';
    expect(claims).toContain('https://sso.test.si.cnr.it/auth/realms/cnr');
    expect(claims).toContain('selezioni');
    expect(claims).toContain('true');
    expect(page.textContent).toContain(`Bearer ${SSO_TOKEN}`);
    expect(page.textContent).toContain('/openapi/v1/call/commissions');
  });

  it('explains how to get a new token when the session has none', () => {
    const page = setup({ ...baseAccess, oidc_access_token: null, oidc_expires_at: null, oidc_claims: {} });

    expect(page.querySelector('[data-testid="sso-token"]')).toBeNull();
    expect(page.querySelector('[data-testid="sso-token-missing"]')).not.toBeNull();
  });
});
