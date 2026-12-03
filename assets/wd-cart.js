/* wd-cart · shared cart bridge for wd- Universal Sections (see UNIVERSAL-SECTIONS-REGELWERK.md, R10)

   window.WD.cart.add(items, options) → Promise<{ response, cart, adapter }>
     items:   [{ id: variantId, quantity, properties? }]
     options: { after: 'drawer' | 'reload' | 'cart', source?: Element }
   One POST to cart/add.js with all items. On success the response goes to exactly one adapter and
   `wd:cart:added` (detail: { items, response, cart, adapter }) is always dispatched on document.
   Without a matching adapter, or without a drawer to open, the browser goes to /cart.
   On error the promise rejects with an Error whose message is Shopify's description, e.g. for 422 stock.
   Loading this file several times (one script tag per section) registers nothing twice.

   Adapters, verified by reading the theme code of the test themes in shop ihjghn-26 (03.12.2026):

   Dawn 16.2.0
     Elements <cart-notification> (cart_type "notification") or <cart-drawer> (cart_type "drawer"), both with
     getSectionsToRender() and renderContents(response); renderContents opens the notification/drawer.
     Event: publish(PUB_SUB_EVENTS.cartUpdate, { source, cartData }), PUB_SUB_EVENTS.cartUpdate = 'cart-update'
     (assets/constants.js, assets/pubsub.js, same order as assets/product-form.js: publish, then render).
     cart-notification renders the line of response.key; a multi-item response has no top-level key, so the
     first item's key/id is handed over. cart_type "page" has neither element → fallback /cart.

   Horizon 4.5.0
     Shopify standard events from the importmap entry "@shopify/events" (cdn.shopify.com/storefront/
     standard-events.js): CartLinesUpdateEvent (StandardEvents.cartLinesUpdate, "…cart:lines-update",
     bubbles) with { action: 'add', context: 'product', lines, promise }, dispatched before the request; the
     deferred promise resolves with { cart: CartLinesUpdateEvent.createCartFromAjaxResponse(cart.js), detail:
     { items, source, sourceId, itemCount, sections, didError } } as in assets/product-form.js
     (#processBatchAddToCart). Listeners: cart-icon.js (bubble), component-cart-items.js (sections),
     cart-drawer.js (auto-open only with the theme setting auto_open_cart_drawer, default false).
     Section ids for the response: data-section-id of every <cart-items-component>.
     Drawer: <cart-drawer-component> inside <theme-drawer>, opened with theme-drawer.open().

   Horizon 2.1.6
     Importmap entry "@theme/events": CartAddEvent(resource, sourceId, data), eventName ThemeEvents.cartUpdate
     = 'cart:update', bubbles. data { source, itemCount, sections, didError }; cart-icon.js treats itemCount as
     absolute unless source === 'product-form-component', so the absolute cart count is sent.
     component-cart-items.js morphs data.sections[sectionId]. Drawer: <cart-drawer-component>.open()
     (auto-open only with auto_open_cart_drawer, default false). */

(() => {
  window.WD = window.WD || {};
  if (window.WD.cart) return;

  const root = () => window.Shopify?.routes?.root || '/';

  const importMap = () => {
    try {
      const script = document.querySelector('script[type="importmap"]');
      return script ? JSON.parse(script.textContent).imports || {} : {};
    } catch (error) {
      return {};
    }
  };

  const fetchCart = async () => {
    const response = await fetch(`${root()}cart.js`, { headers: { Accept: 'application/json' } });
    return response.json();
  };

  const errorFrom = (json, status) => {
    const message = (json && (json.description || json.message)) || `Error ${status}`;
    const error = new Error(typeof message === 'string' ? message : JSON.stringify(message));
    error.status = (json && json.status) || status;
    return error;
  };

  /* Adapters: detect() → true when the theme matches. prepare() runs before the request (may return
     section ids), success()/failure() hand the result to the theme, open() shows its drawer. */

  const dawn = {
    name: 'dawn',
    cart: null,
    detect() {
      this.cart = document.querySelector('cart-notification') || document.querySelector('cart-drawer');
      return !!(this.cart && typeof this.cart.renderContents === 'function' && typeof this.cart.getSectionsToRender === 'function');
    },
    async prepare() {
      if (typeof this.cart.setActiveElement === 'function') this.cart.setActiveElement(document.activeElement);
      return this.cart.getSectionsToRender().map((section) => section.id);
    },
    async success(response, context) {
      const first = response.items?.[0] || {};
      const state = { ...response, key: response.key || first.key, id: response.id || first.id };
      // Dawn's globals from constants.js / pubsub.js (classic scripts, shared global scope).
      if (typeof publish === 'function' && typeof PUB_SUB_EVENTS !== 'undefined') {
        publish(PUB_SUB_EVENTS.cartUpdate, { source: context.sourceName, cartData: response });
      }
      // renderContents also opens the notification/drawer, so only when the page stays.
      if (context.after === 'drawer') {
        this.cart.classList.remove('is-empty');
        this.cart.renderContents(state);
      }
      return true;
    },
    async failure() {},
  };

  const horizonStandard = {
    name: 'horizon-standard-events',
    detect() {
      return !!importMap()['@shopify/events'] && !!document.querySelector('cart-drawer-component, cart-items-component');
    },
    async prepare(items, context) {
      const { CartLinesUpdateEvent } = await import('@shopify/events');
      // Per call, so two sections adding at the same time do not share one promise.
      context.CartLinesUpdateEvent = CartLinesUpdateEvent;
      context.deferred = CartLinesUpdateEvent.createPromise();
      context.dispatchTarget.dispatchEvent(
        new CartLinesUpdateEvent({
          action: 'add',
          context: 'product',
          lines: items.map((item) => ({ merchandiseId: String(item.id), quantity: item.quantity })),
          promise: context.deferred.promise,
        })
      );
      return [...document.querySelectorAll('cart-items-component')].map((el) => el.dataset.sectionId).filter(Boolean);
    },
    resolve(cart, context, extra) {
      context.deferred?.resolve({
        cart: context.CartLinesUpdateEvent.createCartFromAjaxResponse(cart),
        detail: {
          items: cart.items,
          source: context.sourceName,
          sourceId: context.sourceId,
          itemCount: context.itemCount,
          ...extra,
        },
      });
    },
    async success(response, context) {
      if (!context.cart) {
        context.deferred?.reject(new Error('cart.js unavailable'));
        return false;
      }
      this.resolve(context.cart, context, { sections: response.sections, didError: false });
      return true;
    },
    async failure(context) {
      if (!context.deferred) return;
      try {
        this.resolve(await fetchCart(), context, { didError: true });
      } catch (error) {
        context.deferred.reject(error);
      }
    },
    open() {
      const drawer = document.querySelector('cart-drawer-component')?.closest('theme-drawer');
      if (!drawer || typeof drawer.open !== 'function') return false;
      if (!drawer.isOpen) drawer.open();
      return true;
    },
  };

  const horizonTheme = {
    name: 'horizon-theme-events',
    detect() {
      return !!importMap()['@theme/events'] && !!document.querySelector('cart-drawer-component, cart-items-component, cart-icon');
    },
    async prepare(items, context) {
      const { CartAddEvent } = await import('@theme/events');
      if (!CartAddEvent) throw new Error('CartAddEvent missing');
      context.CartAddEvent = CartAddEvent;
      return [...document.querySelectorAll('cart-items-component')].map((el) => el.dataset.sectionId).filter(Boolean);
    },
    async success(response, context) {
      if (!context.cart) return false;
      context.dispatchTarget.dispatchEvent(
        new context.CartAddEvent({}, context.sourceId, {
          source: context.sourceName,
          itemCount: context.cart.item_count,
          sections: response.sections,
          didError: false,
        })
      );
      return true;
    },
    async failure() {},
    open() {
      const drawer = document.querySelector('cart-drawer-component');
      if (!drawer || typeof drawer.open !== 'function') return false;
      drawer.open();
      return true;
    },
  };

  const ADAPTERS = [dawn, horizonStandard, horizonTheme];

  // Exactly one adapter. Horizon 4.5 also maps "@theme/events" (without CartAddEvent), so the order matters.
  const pickAdapter = () => ADAPTERS.find((adapter) => adapter.detect()) || null;

  async function add(items, options = {}) {
    const after = options.after || 'drawer';
    const source = options.source instanceof Element ? options.source : document.body;
    const context = {
      after,
      dispatchTarget: source,
      sourceName: options.sourceName || 'wd-cart',
      sourceId: options.sourceId || source.id || 'wd-cart',
      itemCount: items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0),
      cart: null,
    };

    let adapter = pickAdapter();
    let sections = [];
    if (adapter) {
      try {
        sections = await adapter.prepare(items, context);
      } catch (error) {
        // Theme module not loadable: continue without adapter (fallback /cart).
        adapter = null;
      }
    }

    const body = {
      items: items.map((item) => ({ id: Number(item.id), quantity: Number(item.quantity), properties: item.properties || {} })),
    };
    if (sections.length) {
      body.sections = sections.join(',');
      body.sections_url = window.location.pathname;
    }

    let response;
    let json = null;
    try {
      response = await fetch(`${root()}cart/add.js`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify(body),
      });
      json = await response.json().catch(() => null);
    } catch (networkError) {
      if (adapter) await adapter.failure(context);
      throw networkError;
    }

    if (!response.ok || !json || json.status) {
      if (adapter) await adapter.failure(context);
      throw errorFrom(json, response.status);
    }

    // Horizon needs the whole cart (count, lines); Dawn renders from the add.js sections alone.
    try {
      context.cart = await fetchCart();
    } catch (error) {
      context.cart = null;
    }

    let handled = false;
    if (adapter) handled = await adapter.success(json, context);

    document.dispatchEvent(
      new CustomEvent('wd:cart:added', {
        detail: { items, response: json, cart: context.cart, adapter: adapter ? adapter.name : null },
      })
    );

    if (after === 'reload') {
      window.location.reload();
    } else if (after === 'cart') {
      window.location.href = `${root()}cart`;
    } else {
      // Drawer: Dawn renders and opens in success(); Horizon opens here; no adapter/drawer → /cart.
      const opened = adapter && handled && (adapter === dawn || (typeof adapter.open === 'function' && adapter.open()));
      if (!opened) window.location.href = `${root()}cart`;
    }

    return { response: json, cart: context.cart, adapter: adapter ? adapter.name : null };
  }

  window.WD.cart = { add };
})();
