import axios from 'axios';

const BASE_URL = process.env.API_URL || 'http://localhost:3001';

describe('UniPass API E2E', () => {
  it('GET /api/health returns ok', async () => {
    const res = await axios.get(`${BASE_URL}/api/health`);
    expect(res.status).toBe(200);
    expect(res.data).toEqual({ status: 'ok', service: 'unipass-api' });
  });

  it('GET /api/ready reports readiness', async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/ready`);
      expect([200, 503]).toContain(res.status);
    } catch (error) {
      expect((error as { response?: { status?: number } }).response?.status).toBe(503);
    }
  });

  it('GET /.well-known/openid-configuration returns OIDC discovery', async () => {
    const res = await axios.get(`${BASE_URL}/.well-known/openid-configuration`);
    expect(res.status).toBe(200);
    expect(res.data.authorization_endpoint).toContain('/oauth/authorize');
    expect(res.data.token_endpoint).toContain('/oauth/token');
    expect(res.data.jwks_uri).toContain('/.well-known/jwks.json');
  });

  it('GET /api/auth/me without cookie returns 401', async () => {
    await expect(axios.get(`${BASE_URL}/api/auth/me`)).rejects.toMatchObject({
      response: { status: 401 },
    });
  });

  it('GET /api/clients without cookie returns 401', async () => {
    await expect(axios.get(`${BASE_URL}/api/clients`)).rejects.toMatchObject({
      response: { status: 401 },
    });
  });
});
