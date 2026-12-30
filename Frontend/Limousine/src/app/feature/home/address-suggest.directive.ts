import { Directive, ElementRef, OnDestroy, inject } from '@angular/core';

// Address suggestions while typing (Photon / OpenStreetMap, free public server)
@Directive({
  selector: 'input[appAddressSuggest]',
  standalone: true,
  host: { '(input)': 'onInput()', '(blur)': 'close()', '(keydown.escape)': 'close()' }
})
export class AddressSuggestDirective implements OnDestroy {
  private readonly input = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
  private timer?: ReturnType<typeof setTimeout>;
  private request?: AbortController;
  private list?: HTMLDivElement;
  private picking = false;

  onInput(): void {
    if (this.picking) return;
    this.close();
    const q = this.input.value.trim();
    if (q.length >= 3) this.timer = setTimeout(() => this.search(q), 400);
  }

  private async search(q: string): Promise<void> {
    this.request = new AbortController();
    const lang = document.documentElement.lang.startsWith('fr') ? 'fr' : 'en';
    // lat / lon: results near Montreal come first
    const url = `https://photon.komoot.io/api/?limit=5&lang=${lang}&lat=45.5019&lon=-73.5674&q=${encodeURIComponent(q)}`;
    try {
      const res = await fetch(url, { signal: this.request.signal });
      if (!res.ok) return;
      const data = await res.json();
      const names: string[] = data.features.map((f: { properties: Record<string, string> }) => {
        const p = f.properties;
        const street = [p['housenumber'], p['street']].filter(Boolean).join(' ');
        const parts = [p['name'], street, p['city'], p['state'], p['country']].filter(Boolean);
        return [...new Set(parts)].join(', ');
      });
      this.show([...new Set(names)]);
    } catch {
      // no suggestions: the customer can still type the address
    }
  }

  private show(names: string[]): void {
    const parent = this.input.parentElement;
    if (!names.length || !parent || document.activeElement !== this.input) return;
    parent.style.position = 'relative';
    const list = document.createElement('div');
    list.style.cssText = `position:absolute;z-index:50;left:${this.input.offsetLeft}px;top:${this.input.offsetTop + this.input.offsetHeight + 4}px;width:${this.input.offsetWidth}px;background:#fff;color:#0a1633;border:1px solid #d3dae6;border-radius:10px;box-shadow:0 10px 24px rgba(10,22,51,.18);overflow:hidden;text-align:start;text-transform:none;letter-spacing:normal`;
    list.addEventListener('mousedown', e => e.preventDefault());
    for (const name of names) {
      const item = document.createElement('div');
      item.textContent = name;
      item.style.cssText = 'padding:10px 12px;cursor:pointer;font-size:14px;line-height:1.4;border-bottom:1px solid #eef1f6';
      item.addEventListener('click', e => { e.preventDefault(); this.pick(name); });
      list.appendChild(item);
    }
    const credit = document.createElement('div');
    credit.textContent = '\u00a9 OpenStreetMap contributors';
    credit.style.cssText = 'padding:4px 12px;font-size:11px;color:#6b7690';
    list.appendChild(credit);
    parent.appendChild(list);
    this.list = list;
  }

  private pick(name: string): void {
    this.picking = true;
    this.input.value = name;
    this.input.dispatchEvent(new Event('input', { bubbles: true }));   // updates ngModel
    this.picking = false;
    this.close();
  }

  close(): void {
    clearTimeout(this.timer);
    this.request?.abort();
    this.list?.remove();
    this.list = undefined;
  }

  ngOnDestroy(): void { this.close(); }
}