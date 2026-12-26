export const environment = {
  production: false,
  get baseUrl(): string {
    if (typeof window !== 'undefined' && (window as any).__env?.baseUrl) {
      return (window as any).__env.baseUrl;
    }
    if (typeof window !== 'undefined' && !/^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname)) {
      return '';
    }
    return 'http://localhost:5205';
  },
  get apiUrl(): string {
    return `${this.baseUrl}/api`;
  }
};
