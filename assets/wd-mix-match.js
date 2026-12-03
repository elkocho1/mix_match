/* wd-mix-match · Universal Section (see UNIVERSAL-SECTIONS-REGELWERK.md)
   Selection state per variant id, persisted in localStorage per section id. Counters, variant select,
   filter (pills, search, sort), tier progress and the sticky bar. "In den Warenkorb" sends the whole
   selection in one request through the shared cart bridge assets/wd-cart.js (window.WD.cart.add).
   Set up in connectedCallback, clean up in disconnectedCallback: when the theme editor re-renders the
   section, the old element disconnects (listeners, observers and timers go with it) and the new one
   connects, so no shopify:section:load/unload handling is needed.
   The sticky bar never listens to scroll events (Horizon 4.5 scrolls inside .page-wrapper, not the window):
   two IntersectionObservers decide whether it is shown and whether it is docked at the end of the section. */

if (!customElements.get('wd-mix-match')) {
  const STORAGE_PREFIX = 'wd-mix-match:';
  const SEARCH_DELAY = 200;
  const MAX_THUMBS = 4;
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const supportsCommand = 'commandForElement' in HTMLButtonElement.prototype;
  const supportsClosedBy = 'closedBy' in HTMLDialogElement.prototype;

  const getStorage = () => {
    try {
      const storage = window.localStorage;
      const probe = '__wd-mix-match__';
      storage.setItem(probe, probe);
      storage.removeItem(probe);
      return storage;
    } catch (error) {
      return null;
    }
  };

  // shop.money_format arrives HTML-escaped and may contain markup or entities: keep the plain text.
  const decodeFormat = (value) => {
    const text = new DOMParser().parseFromString(value || '', 'text/html').body.textContent || '';
    return text.trim() || '{{amount}}';
  };

  const delimit = (cents, precision, thousands, decimal) => {
    const [whole, fraction] = (Math.round(cents) / 100).toFixed(precision).split('.');
    const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
    return fraction ? grouped + decimal + fraction : grouped;
  };

  // Same placeholders as Shopify's money filter.
  const formatMoney = (cents, format) =>
    format.replace(/\{\{\s*(\w+)\s*\}\}/, (match, key) => {
      switch (key) {
        case 'amount_no_decimals':
          return delimit(cents, 0, ',', '.');
        case 'amount_with_comma_separator':
          return delimit(cents, 2, '.', ',');
        case 'amount_no_decimals_with_comma_separator':
          return delimit(cents, 0, '.', ',');
        case 'amount_with_apostrophe_separator':
          return delimit(cents, 2, "'", '.');
        case 'amount_no_decimals_with_space_separator':
          return delimit(cents, 0, ' ', '');
        case 'amount_with_space_separator':
          return delimit(cents, 2, ' ', ',');
        case 'amount_with_period_and_space_separator':
          return delimit(cents, 2, ' ', '.');
        default:
          return delimit(cents, 2, ',', '.');
      }
    });

  const fill = (template, values) =>
    Object.entries(values).reduce((text, [key, value]) => text.split(`[${key}]`).join(String(value)), template || '');

  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  class WdMixMatch extends HTMLElement {
    connectedCallback() {
      this.abort = new AbortController();
      const { signal } = this.abort;

      this.storage = getStorage();
      this.storageKey = STORAGE_PREFIX + this.dataset.sectionId;
      this.moneyFormat = decodeFormat(this.dataset.moneyFormat);
      this.text = {
        progress: this.dataset.textProgress,
        max: this.dataset.textMax,
        tierQty: this.dataset.textTierQty,
        count: this.dataset.textCount,
        perPortion: this.dataset.textPerPortion,
        remove: this.dataset.textRemove,
        quantity: this.dataset.textQuantity,
        decrease: this.dataset.textDecrease,
        increase: this.dataset.textIncrease,
        active: this.dataset.textActive,
        error: this.dataset.textError,
      };
      this.afterAdd = this.dataset.afterAdd || 'drawer';
      this.busy = false;
      this.filter = { group: 'all', query: '', sort: 'recommended' };

      this.collectItems();
      this.tiers = [...this.querySelectorAll('[data-tiers] [data-tier]')].map((el) => ({
        el,
        min: Number(el.dataset.min),
        discount: Number(el.dataset.discount) || 0,
        label: el.dataset.label,
      }));
      this.miniTiers = [...this.querySelectorAll('[data-mini-tier]')];

      this.sticky = this.querySelector('[data-sticky]');
      this.spacer = this.querySelector('[data-sticky-spacer]');
      this.sentinel = this.querySelector('[data-sticky-sentinel]');
      this.status = this.querySelector('[data-sticky-status]');
      this.activeText = this.querySelector('[data-sticky-active]');
      this.cta = this.querySelector('[data-add]');
      this.cartError = this.querySelector('[data-cart-error]');
      this.toggle = this.querySelector('[data-selection-toggle]');
      this.selection = this.querySelector('[data-selection]');
      this.list = this.querySelector('[data-selection-list]');
      this.thumbs = this.querySelector('[data-thumbs]');
      this.search = this.querySelector('[data-search]');
      this.sortSelect = this.querySelector('[data-sort]');
      this.noResults = this.querySelector('[data-no-results]');
      this.dialog = this.querySelector('[data-how]');
      this.selectionOpen = false;
      this.hasItems = false;

      this.state = this.load();
      // Browsers may restore select values on reload: sync price, image and counter with them.
      this.items.forEach((item) => this.applyVariant(item));
      if (this.search?.value) this.filter.query = this.search.value.trim().toLowerCase();
      if (this.sortSelect) this.filter.sort = this.sortSelect.value;

      this.addEventListener('click', (event) => this.onClick(event), { signal });
      this.addEventListener('change', (event) => this.onChange(event), { signal });
      this.addEventListener('input', (event) => this.onInput(event), { signal });
      document.addEventListener('keydown', (event) => this.onKeydown(event), { signal });

      if (window.Shopify?.designMode) {
        // Selecting a group block in the editor resets filter and search so the group is visible.
        document.addEventListener(
          'shopify:block:select',
          (event) => {
            if (event.detail?.sectionId !== this.dataset.sectionId) return;
            const group = event.target.closest?.('[data-group]');
            if (!group || !this.contains(group)) return;
            this.filter.group = 'all';
            this.filter.query = '';
            if (this.search) this.search.value = '';
            this.applyFilter();
          },
          { signal }
        );
      }

      this.setupSticky(signal);
      this.applySort();
      this.applyFilter();
      this.render();
    }

    disconnectedCallback() {
      this.abort?.abort();
      clearTimeout(this.searchTimer);
      this.visibilityObserver?.disconnect();
      this.dockObserver?.disconnect();
      this.resizeObserver?.disconnect();
    }

    money(cents) {
      return formatMoney(cents, this.moneyFormat);
    }

    collectItems() {
      this.items = [];
      this.variants = new Map();
      this.querySelectorAll('[data-item]').forEach((item) => {
        let data = null;
        try {
          data = JSON.parse(item.querySelector('[data-product-json]')?.textContent || 'null');
        } catch (error) {
          data = null;
        }
        if (!data || !Array.isArray(data.variants)) return;

        const card = item.querySelector('.wd-mix-match__card');
        const product = { ...data, cardBg: card?.style.getPropertyValue('--wd-mm-card-bg').trim() || '' };
        product.variants.forEach((variant) => {
          if (!this.variants.has(variant.id)) this.variants.set(variant.id, { ...variant, product });
        });

        const image = item.querySelector('.wd-mix-match__image');
        item.wd = {
          product,
          card,
          image,
          original: image ? { src: image.getAttribute('src'), srcset: image.getAttribute('srcset') } : null,
          select: item.querySelector('[data-variant-select]'),
          minus: item.querySelector('[data-qty-minus]'),
          plus: item.querySelector('[data-qty-plus]'),
          value: item.querySelector('[data-qty-value]'),
          price: item.querySelector('[data-price-current]'),
          compare: item.querySelector('[data-price-compare]'),
          unit: item.querySelector('[data-unit-price]'),
        };
        this.items.push(item);
      });
    }

    /* State */

    load() {
      const state = new Map();
      if (!this.storage) return state;
      let saved = null;
      try {
        saved = JSON.parse(this.storage.getItem(this.storageKey) || 'null');
      } catch (error) {
        saved = null;
      }
      const entries = saved && typeof saved.items === 'object' && saved.items ? Object.entries(saved.items) : [];
      entries.forEach(([id, qty]) => {
        const variant = this.variants.get(Number(id));
        let amount = Math.floor(Number(qty));
        if (!variant || !variant.available || !(amount > 0)) return;
        if (variant.max !== null) amount = Math.min(amount, variant.max);
        if (amount > 0) state.set(variant.id, amount);
      });
      // Drop what no longer exists or is sold out.
      if (state.size !== entries.length) this.save(state);
      return state;
    }

    save(state = this.state) {
      if (!this.storage) return;
      try {
        if (state.size) this.storage.setItem(this.storageKey, JSON.stringify({ v: 1, items: Object.fromEntries(state) }));
        else this.storage.removeItem(this.storageKey);
      } catch (error) {
        // Storage full or blocked: the selection simply is not remembered.
      }
    }

    setQty(id, qty) {
      const variant = this.variants.get(id);
      if (!variant) return;
      let amount = Math.max(0, Math.floor(qty));
      if (!variant.available) amount = 0;
      if (variant.max !== null) amount = Math.min(amount, variant.max);
      if (amount > 0) this.state.set(id, amount);
      else this.state.delete(id);
      this.showError('');
      this.save();
      this.render();
    }

    /* Cart (assets/wd-cart.js): one request with every selected variant */

    async addToCart() {
      if (this.busy || !this.state.size) return;
      if (!window.WD?.cart?.add) {
        this.showError(this.text.error);
        return;
      }
      this.busy = true;
      this.cta?.setAttribute('aria-busy', 'true');
      this.cta?.setAttribute('aria-disabled', 'true');
      this.showError('');
      const items = [...this.state].map(([id, quantity]) => ({
        id,
        quantity,
        properties: { _wd_mix_match: this.dataset.sectionId },
      }));
      try {
        await window.WD.cart.add(items, {
          after: this.afterAdd,
          source: this,
          sourceName: 'wd-mix-match',
          sourceId: this.dataset.sectionId,
        });
        // Success: the selection lives in the cart now.
        this.toggleSelection(false);
        this.state.clear();
        this.save();
        this.render();
      } catch (error) {
        // The selection stays; Shopify's message (e.g. stock, 422) is shown in the bar.
        this.showError(error?.message || this.text.error);
      } finally {
        this.busy = false;
        this.cta?.removeAttribute('aria-busy');
        this.cta?.removeAttribute('aria-disabled');
      }
    }

    showError(message) {
      if (!this.cartError) return;
      this.cartError.hidden = !message;
      if (this.cartError.textContent !== message) this.cartError.textContent = message;
    }

    currentVariantId(item) {
      return Number(item.wd.select ? item.wd.select.value : item.dataset.variantId);
    }

    /* Events */

    onClick(event) {
      if (this.dialog && event.target === this.dialog && !supportsClosedBy) {
        this.dialog.close();
        return;
      }
      const button = event.target.closest('button');
      if (!button || !this.contains(button)) return;

      if (button.matches('[data-qty-minus], [data-qty-plus]')) {
        const item = button.closest('[data-item]');
        if (!item?.wd) return;
        const id = this.currentVariantId(item);
        const step = button.hasAttribute('data-qty-plus') ? 1 : -1;
        this.setQty(id, (this.state.get(id) || 0) + step);
      } else if (button.matches('[data-line]')) {
        const id = Number(button.dataset.variantId);
        const qty = this.state.get(id) || 0;
        const action = button.dataset.line;
        this.setQty(id, action === 'remove' ? 0 : qty + (action === 'plus' ? 1 : -1));
      } else if (button.matches('[data-filter]')) {
        this.filter.group = button.dataset.filter;
        this.applyFilter();
      } else if (button.matches('[data-selection-toggle]')) {
        this.toggleSelection();
      } else if (button.matches('[data-add]')) {
        this.addToCart();
      } else if (!supportsCommand && button.matches('[data-how-open]')) {
        this.dialog?.showModal();
      } else if (!supportsCommand && button.matches('[data-how-close]')) {
        this.dialog?.close();
      }
    }

    onChange(event) {
      const target = event.target;
      if (target.matches('[data-variant-select]')) {
        const item = target.closest('[data-item]');
        if (!item?.wd) return;
        item.dataset.variantId = target.value;
        this.applyVariant(item);
        this.renderCard(item);
        if (this.filter.sort.startsWith('price')) this.applySort();
      } else if (target.matches('[data-sort]')) {
        this.filter.sort = target.value;
        this.applySort();
      }
    }

    onInput(event) {
      if (!event.target.matches('[data-search]')) return;
      clearTimeout(this.searchTimer);
      const value = event.target.value;
      this.searchTimer = setTimeout(() => {
        this.filter.query = value.trim().toLowerCase();
        this.applyFilter();
      }, SEARCH_DELAY);
    }

    onKeydown(event) {
      if (event.key !== 'Escape' || !this.selectionOpen || this.dialog?.open) return;
      this.toggleSelection(false);
      this.toggle?.focus();
    }

    /* Cards */

    applyVariant(item) {
      const w = item.wd;
      const variant = this.variants.get(this.currentVariantId(item));
      if (!variant) return;
      item.dataset.price = variant.price;
      if (w.price) w.price.textContent = this.money(variant.price);
      if (w.compare) {
        const show = variant.compare > variant.price;
        w.compare.hidden = !show;
        w.compare.textContent = show ? this.money(variant.compare) : '';
      }
      if (w.unit && w.product.portions > 0) {
        // Same as Liquid: integer division of cents.
        w.unit.textContent = fill(this.text.perPortion, { preis: this.money(Math.floor(variant.price / w.product.portions)) });
      }
      if (w.image) {
        const source = variant.image || w.original;
        if (source?.src && w.image.getAttribute('src') !== source.src) {
          if (source.srcset) w.image.setAttribute('srcset', source.srcset);
          else w.image.removeAttribute('srcset');
          w.image.setAttribute('src', source.src);
        }
      }
    }

    renderCard(item) {
      const w = item.wd;
      const id = this.currentVariantId(item);
      const variant = this.variants.get(id);
      const qty = this.state.get(id) || 0;
      if (w.value) w.value.textContent = qty;
      if (w.minus) w.minus.disabled = qty <= 0;
      if (w.plus) w.plus.disabled = !variant || !variant.available || (variant.max !== null && qty >= variant.max);
      w.card?.classList.toggle('wd-mix-match__card--selected', qty > 0);
    }

    /* Filter and sort (client side, per group) */

    applyFilter() {
      const { group, query } = this.filter;
      this.querySelectorAll('[data-filter]').forEach((pill) => {
        pill.setAttribute('aria-pressed', String(pill.dataset.filter === group));
      });
      let anyVisible = false;
      const groups = this.querySelectorAll('[data-group]');
      groups.forEach((section) => {
        const inGroup = group === 'all' || section.dataset.group === group;
        const items = [...section.querySelectorAll('[data-item]')];
        let visible = 0;
        items.forEach((item) => {
          const match = inGroup && (!query || (item.dataset.title || '').includes(query));
          item.hidden = !match;
          if (match) visible += 1;
        });
        const hasItems = items.length > 0;
        // Groups without products only exist in the editor (placeholders); they follow the pill filter.
        section.hidden = !inGroup || (hasItems ? visible === 0 : query !== '');
        const count = section.querySelector('[data-group-count]');
        if (count && hasItems) count.textContent = fill(this.text.count, { anzahl: visible });
        if (!section.hidden) anyVisible = true;
      });
      // Only a filter that hides every existing group counts as "no results".
      if (this.noResults) this.noResults.hidden = anyVisible || groups.length === 0;
    }

    applySort() {
      const mode = this.filter.sort;
      const lang = document.documentElement.lang || undefined;
      const number = (item, key) => Number(item.dataset[key]);
      const compare = (a, b) => {
        let result = 0;
        if (mode === 'price-asc') result = number(a, 'price') - number(b, 'price');
        else if (mode === 'price-desc') result = number(b, 'price') - number(a, 'price');
        else if (mode === 'name') result = (a.dataset.title || '').localeCompare(b.dataset.title || '', lang);
        else if (mode === 'rating') {
          const ra = a.dataset.rating === '' ? -1 : number(a, 'rating');
          const rb = b.dataset.rating === '' ? -1 : number(b, 'rating');
          result = rb - ra;
        }
        return result || number(a, 'index') - number(b, 'index');
      };
      this.querySelectorAll('[data-grid]').forEach((grid) => {
        const items = [...grid.querySelectorAll(':scope > [data-item]')];
        items.sort(compare);
        grid.append(...items);
      });
    }

    /* Tiers and sticky bar */

    totals() {
      let qty = 0;
      let compare = 0;
      let portions = 0;
      let allPortions = true;
      const lines = [];
      this.state.forEach((amount, id) => {
        const variant = this.variants.get(id);
        if (!variant) return;
        qty += amount;
        compare += variant.price * amount;
        if (variant.product.portions > 0) portions += variant.product.portions * amount;
        else allPortions = false;
        lines.push({ variant, amount });
      });
      const active = [...this.tiers].reverse().find((tier) => qty >= tier.min) || null;
      const next = this.tiers.find((tier) => qty < tier.min) || null;
      const discount = active ? active.discount : 0;
      // Like Shopify's automatic percentage discount (measured in the cart, 03.12.2026): the discount
      // is calculated per unit, rounded down to the cent, then multiplied by the quantity.
      const sum = lines.reduce((total, { variant, amount }) => {
        const unitDiscount = Math.floor((variant.price * discount) / 100);
        return total + (variant.price - unitDiscount) * amount;
      }, 0);
      const unit = allPortions && portions > 0 ? Math.round(sum / portions) : null;
      return { qty, compare, sum, discount, active, next, lines, unit };
    }

    render() {
      this.items.forEach((item) => this.renderCard(item));
      const totals = this.totals();
      this.tiers.forEach((tier) => {
        tier.el.classList.toggle('wd-mix-match__tier--reached', totals.qty >= tier.min);
        if (tier === totals.active) tier.el.setAttribute('aria-current', 'step');
        else tier.el.removeAttribute('aria-current');
      });
      this.miniTiers.forEach((el) => {
        el.classList.toggle('wd-mix-match__sticky-tier--reached', totals.qty >= Number(el.dataset.min));
      });
      this.renderSticky(totals);
    }

    renderSticky(totals) {
      if (!this.sticky) return;
      this.hasItems = totals.qty > 0;

      if (this.status) {
        this.status.hidden = this.tiers.length === 0;
        let text = '';
        if (totals.next) {
          text = fill(this.text.progress, {
            anzahl: fill(this.text.tierQty, { anzahl: totals.next.min - totals.qty }),
            stufe: totals.next.label,
          });
        } else if (this.tiers.length) {
          text = this.text.max;
        }
        if (this.status.textContent !== text) this.status.textContent = text;
      }

      // Mobile only (CSS hides it from 750 px, where the segments carry the labels).
      if (this.activeText) {
        const active = totals.active ? fill(this.text.active, { stufe: totals.active.label }) : '';
        this.activeText.hidden = !active;
        this.activeText.textContent = active;
      }

      const count = this.querySelector('[data-selection-count]');
      if (count) count.textContent = totals.qty;

      const compareEl = this.querySelector('[data-total-compare]');
      if (compareEl) {
        compareEl.hidden = totals.discount <= 0 || totals.sum === totals.compare;
        compareEl.textContent = this.money(totals.compare);
      }
      const totalEl = this.querySelector('[data-total]');
      if (totalEl) totalEl.textContent = this.money(totals.sum);

      const unitEl = this.querySelector('[data-sticky-unit]');
      if (unitEl) {
        unitEl.hidden = totals.unit === null;
        unitEl.textContent = totals.unit === null ? '' : fill(this.text.perPortion, { preis: this.money(totals.unit) });
      }

      this.renderThumbs(totals.lines);
      this.renderLines(totals.lines);
      if (!this.hasItems) this.toggleSelection(false);
      this.updateStickyVisibility();
    }

    thumbImage(variant, size) {
      const src = variant.image?.thumb || variant.product.thumb;
      if (!src) return null;
      const img = element('img');
      img.src = src;
      img.alt = '';
      img.width = size;
      img.height = size;
      return img;
    }

    renderThumbs(lines) {
      if (!this.thumbs) return;
      const nodes = lines.slice(0, MAX_THUMBS).map(({ variant }) => {
        const li = element('li', 'wd-mix-match__thumb');
        if (variant.product.cardBg) li.style.setProperty('--wd-mm-thumb-bg', variant.product.cardBg);
        const img = this.thumbImage(variant, 36);
        if (img) li.append(img);
        return li;
      });
      if (lines.length > MAX_THUMBS) {
        nodes.push(element('li', 'wd-mix-match__thumb wd-mix-match__thumb--more', `+${lines.length - MAX_THUMBS}`));
      }
      this.thumbs.replaceChildren(...nodes);
    }

    icon(name) {
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      const use = document.createElementNS(SVG_NS, 'use');
      use.setAttribute('href', `#${this.id}-${name}`);
      svg.append(use);
      return svg;
    }

    lineButton(action, variant, label, iconName, disabled) {
      const button = element('button', 'wd-mix-match__line-button');
      button.type = 'button';
      button.dataset.line = action;
      button.dataset.variantId = variant.id;
      button.setAttribute('aria-label', label);
      button.disabled = disabled;
      button.append(this.icon(iconName));
      return button;
    }

    renderLines(lines) {
      if (!this.list) return;
      // Keep keyboard focus on the same control of the same line across the re-render.
      const active = document.activeElement;
      const focus = active && this.list.contains(active) ? { id: active.dataset.variantId, line: active.dataset.line } : null;

      const nodes = lines.map(({ variant, amount }) => {
        const name = variant.product.single ? variant.product.title : `${variant.product.title} – ${variant.title}`;
        const li = element('li', 'wd-mix-match__line');
        li.dataset.variantId = variant.id;

        const thumb = element('span', 'wd-mix-match__line-thumb');
        if (variant.product.cardBg) thumb.style.setProperty('--wd-mm-thumb-bg', variant.product.cardBg);
        const img = this.thumbImage(variant, 44);
        if (img) thumb.append(img);

        const info = element('span', 'wd-mix-match__line-info');
        info.append(element('span', 'wd-mix-match__line-title', variant.product.title));
        if (!variant.product.single) info.append(element('span', 'wd-mix-match__line-variant', variant.title));
        info.append(element('span', 'wd-mix-match__line-price', this.money(variant.price * amount)));

        const qty = element('span', 'wd-mix-match__line-qty');
        qty.setAttribute('role', 'group');
        qty.setAttribute('aria-label', `${this.text.quantity}: ${name}`);
        const atMax = variant.max !== null && amount >= variant.max;
        qty.append(
          this.lineButton('minus', variant, `${this.text.decrease}: ${name}`, 'minus', false),
          element('output', 'wd-mix-match__line-value', String(amount)),
          this.lineButton('plus', variant, `${this.text.increase}: ${name}`, 'plus', atMax)
        );

        li.append(thumb, info, qty, this.lineButton('remove', variant, `${this.text.remove}: ${name}`, 'close', false));
        return li;
      });
      this.list.replaceChildren(...nodes);

      if (focus) {
        const target =
          this.list.querySelector(`[data-variant-id="${focus.id}"][data-line="${focus.line}"]:not(:disabled)`) ||
          this.list.querySelector(`[data-variant-id="${focus.id}"][data-line="minus"]`) ||
          this.list.querySelector('[data-line]') ||
          this.toggle;
        target?.focus();
      }
    }

    toggleSelection(force) {
      if (!this.selection || !this.toggle) return;
      const open = force === undefined ? !this.selectionOpen : force;
      if (open && !this.hasItems) return;
      this.selectionOpen = open;
      this.selection.hidden = !open;
      this.toggle.setAttribute('aria-expanded', String(open));
    }

    setupSticky(signal) {
      if (!this.sticky) return;
      this.inView = !('IntersectionObserver' in window);
      this.docked = false;
      this.stickyHeight = 0;

      if ('IntersectionObserver' in window) {
        // Shown while any part of the section (incl. the reserved space) is on screen.
        this.visibilityObserver = new IntersectionObserver((entries) => {
          this.inView = entries[entries.length - 1].isIntersecting;
          this.updateStickyVisibility();
        });
        this.visibilityObserver.observe(this);
        // Docked once the end of the section has reached the bottom of the viewport (or is above it).
        // boundingClientRect instead of rootBounds: rootBounds is null inside the editor's cross-origin iframe.
        this.dockObserver = new IntersectionObserver((entries) => {
          const entry = entries[entries.length - 1];
          this.docked = entry.isIntersecting || entry.boundingClientRect.top < 0;
          this.updateStickyVisibility();
        });
        if (this.sentinel) this.dockObserver.observe(this.sentinel);
      }
      if ('ResizeObserver' in window) {
        this.resizeObserver = new ResizeObserver((entries) => {
          if (entries.some((entry) => entry.target === this)) this.placeSticky();
          if (!this.sticky.hidden) this.stickyHeight = this.sticky.offsetHeight;
          this.updateSpacer();
        });
        this.resizeObserver.observe(this.sticky);
        // The section's own box: changes when a theme drawer squeezes the page or the window resizes.
        this.resizeObserver.observe(this);
      }
      this.placeSticky();
      this.sticky.addEventListener(
        'animationend',
        () => this.sticky.classList.remove('wd-mix-match__sticky--enter'),
        { signal }
      );
    }

    updateStickyVisibility() {
      if (!this.sticky) return;
      const show = this.hasItems && this.inView;
      const wasHidden = this.sticky.hidden;
      this.sticky.classList.toggle('wd-mix-match__sticky--docked', this.docked);
      this.sticky.hidden = !show;
      if (show && wasHidden && !this.docked) this.sticky.classList.add('wd-mix-match__sticky--enter');
      if (show) this.stickyHeight = this.sticky.offsetHeight;
      this.updateSpacer();
    }

    // The fixed bar takes the section's horizontal position and width instead of the whole viewport.
    placeSticky() {
      if (!this.sticky) return;
      const box = this.getBoundingClientRect();
      this.sticky.style.setProperty('--wd-mm-sticky-left', `${Math.round(box.left)}px`);
      this.sticky.style.setProperty('--wd-mm-sticky-width', `${Math.round(box.width)}px`);
    }

    // Reserve the bar's height at the end of the section so it covers neither the last cards nor the footer.
    updateSpacer() {
      if (!this.spacer) return;
      const height = this.hasItems ? this.stickyHeight || this.sticky.offsetHeight : 0;
      this.spacer.style.height = `${height}px`;
    }
  }

  customElements.define('wd-mix-match', WdMixMatch);
}
