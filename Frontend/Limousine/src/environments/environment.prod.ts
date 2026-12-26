export const environment = {
  production: true,
  get baseUrl(): string {
    if (typeof window !== 'undefined' && (window as any).__env?.baseUrl) {
      return (window as any).__env.baseUrl;
    }
    if (typeof window !== 'undefined') {
      return /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname)
        ? 'http://localhost:5205'
        : '';
    }
    const serverBaseUrl = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.['API_BASE_URL'];
    return serverBaseUrl || 'http://localhost:5205';
  },
  get apiUrl(): string {
    return `${this.baseUrl}/api`;
  }
};
