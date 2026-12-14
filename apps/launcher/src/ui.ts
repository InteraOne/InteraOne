/**
 * Widget UI Manager
 * Handles button, iframe, and UI interactions
 */

import { WidgetConfig, WidgetServerConfig, WidgetState } from './types';

const DOCK_TRANSITION = 'width 0.34s cubic-bezier(0.22, 1, 0.36, 1), height 0.34s cubic-bezier(0.22, 1, 0.36, 1), border-radius 0.34s cubic-bezier(0.22, 1, 0.36, 1), transform 0.34s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.18s ease';

const DEFAULT_OUTSIDE_SUGGESTIONS: Array<{ text: string; showOutside: boolean }> = [
  { text: 'Get help with a question', showOutside: true },
  { text: 'Learn about services', showOutside: true },
  { text: 'Contact support', showOutside: true },
];

export class WidgetUI {
  private config: WidgetConfig;
  private state: WidgetState;
  private button: HTMLElement | null = null;
  private launcherInput: HTMLInputElement | null = null;
  private iframe: HTMLIFrameElement | null = null;

  private dockContainer: HTMLElement | null = null;
  private outsideChipsContainer: HTMLElement | null = null;
  private openSoundContext: AudioContext | null = null;
  private onToggle?: (isOpen: boolean) => void;
  private customSize: { width: number; height: number } | null = null;
  private activePanelWidth: number | null = null;
  private hostWidth: string | null = null;
  private hostHeight: string | null = null;
  private hostOverflowY: string | null = null;
  private hostOverflowX: string | null = null;
  private hostTransition: string | null = null;
  private documentOverflow: string | null = null;
  private hostMinHeight: string | null = null;
  private pageVisible = true;
  private resizeHandler: (() => void) | null = null;
  private scrollHandler: (() => void) | null = null;
  private scrollEndTimer: number | null = null;
  private mobileCloseTimer: number | null = null;
  private outsideChipsRevealFrame: number | null = null;
  private outsideChipsHideTimer: number | null = null;
  private outsideChipsExitTimer: number | null = null;
  private outsideChipsVisible = false;
  private isLauncherHovered = false;
  private isOutsideChipsHovered = false;
  private isPageScrolling = false;
  private outsideClickHandler: ((event: MouseEvent) => void) | null = null;
  private hasStartedChat = false;
  private ignoreOutsideClicksUntil = 0;

  private ensureHostFonts(): void {
    if (document.getElementById('InteraOne-fonts')) return;

    const fontStylesheet = document.createElement('link');
    fontStylesheet.id = 'InteraOne-fonts';
    fontStylesheet.rel = 'stylesheet';
    fontStylesheet.href =
      'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&display=swap';
    document.head.appendChild(fontStylesheet);
  }

  private ensureHostLauncherStyles(): void {
    if (document.getElementById('InteraOne-launcher-styles')) return;
    const style = document.createElement('style');
    style.id = 'InteraOne-launcher-styles';
    style.textContent = '#InteraOne-chat-button .InteraOne-launcher-input::placeholder { color: #8e8c98; opacity: 1; }';
    document.head.appendChild(style);
  }

  private isMobileSheet(): boolean {
    return window.innerWidth <= 768;
  }

  private isFullscreen(): boolean {
    return this.config.fullscreen === true;
  }

  private playOpenSound(): void {
    try {
      const AudioContextConstructor =
        window.AudioContext ||
        (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextConstructor) return;

      const audioContext = this.openSoundContext ?? new AudioContextConstructor();
      this.openSoundContext = audioContext;

      const playTone = () => {
        const now = audioContext.currentTime;
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();

        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(520, now);
        oscillator.frequency.exponentialRampToValueAtTime(700, now + 0.14);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.055, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);

        oscillator.connect(gain).connect(audioContext.destination);
        oscillator.start(now);
        oscillator.stop(now + 0.21);
      };

      if (audioContext.state === 'suspended') {
        void audioContext.resume().then(playTone).catch(() => undefined);
      } else {
        playTone();
      }
    } catch {
      // Audio may be unavailable or blocked by the host browser.
    }
  }

  constructor(config: WidgetConfig, state: WidgetState) {
    this.config = config;
    this.state = state;
  }

  private getLauncherLabel(): string {
    return this.config.appearance?.launcherText?.trim() || 'Open chat';
  }

  private getLauncherTitle(): string {
    return this.config.appearance?.launcherText?.trim() || this.config.displayName || 'Open chat';
  }

  private getBrandColor(): string {
    const color = this.config.appearance?.primaryColor;
    return color && /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#F46D50';
  }

  private getHorizontalPosition(): 'bottom-left' | 'bottom-center' | 'bottom-right' {
    const position = this.config.position || this.config.appearance?.position;
    return position === 'bottom-left' || position === 'bottom-right'
      ? position
      : 'bottom-center';
  }

  private applyHorizontalAnchor(element: HTMLElement): void {
    const position = this.getHorizontalPosition();
    element.style.left = position === 'bottom-right' ? 'auto' : position === 'bottom-left' ? '16px' : '50%';
    element.style.right = position === 'bottom-right' ? '16px' : 'auto';
    element.style.transformOrigin = position === 'bottom-left'
      ? 'bottom left'
      : position === 'bottom-right' ? 'bottom right' : 'bottom center';
    element.style.setProperty('--InteraOne-anchor-translate', position === 'bottom-center' ? '-50%' : '0%');
  }

  /**
   * Merge server-provided config fields into local config.
   */
  applyServerConfig(serverConfig: WidgetServerConfig | null): void {
    if (!serverConfig) return;

    const appearance = serverConfig.appearance || {};

    if (serverConfig.displayName) this.config.displayName = serverConfig.displayName;
    if (appearance.position) this.config.position = appearance.position;

    this.config.appearance = appearance;
    this.config.behavior = serverConfig.behavior;
    this.config.ai = serverConfig.ai;
    this.config.conversation = serverConfig.conversation;
    this.config.features = serverConfig.features;
    this.config.suggestions = serverConfig.suggestions;

    this.button?.style.setProperty('--InteraOne-brand', this.getBrandColor());
    this.updateLauncherLogo();
    if (this.button) this.applyHorizontalAnchor(this.button);
    if (this.dockContainer && !this.state.isOpen) this.applyHorizontalAnchor(this.dockContainer);
    if (this.outsideChipsContainer) this.applyHorizontalAnchor(this.outsideChipsContainer);
  }

  private getWidgetLogoUrl(): string {
    try {
      const url = new URL(this.config.appearance?.logoUrl || '');
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
    } catch {
      return '';
    }
  }

  private updateLauncherLogo(): void {
    const brand = this.button?.querySelector<HTMLElement>('.InteraOne-launcher-brand');
    const divider = this.button?.querySelector<HTMLElement>('.InteraOne-launcher-divider');
    if (!brand || !divider) return;
    const logoUrl = this.getWidgetLogoUrl();
    brand.replaceChildren();
    brand.style.display = logoUrl ? 'flex' : 'none';
    divider.style.display = logoUrl ? 'block' : 'none';
    if (logoUrl) {
      const image = document.createElement('img');
      image.src = logoUrl;
      image.alt = '';
      Object.assign(image.style, { width: '100%', height: '100%', objectFit: 'contain' });
      brand.append(image);
    }
  }


  /**
   * Render the button content without interpolating user-controlled logo URLs
   * into raw HTML. Malformed URLs can otherwise leak text like `"/>` beside the
   * launcher when the browser repairs the broken markup.
   */
  private renderButtonIdleContent(): void {
    if (!this.button) return;

    const brand = document.createElement('span');
    brand.className = 'InteraOne-launcher-brand';
    brand.setAttribute('aria-hidden', 'true');
    Object.assign(brand.style, {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      flex: '0 0 32px',
      width: '32px',
      height: '28px',
      color: 'var(--InteraOne-brand, #F46D50)',
    });

    const divider = document.createElement('span');
    divider.className = 'InteraOne-launcher-divider';
    divider.setAttribute('aria-hidden', 'true');
    Object.assign(divider.style, {
      flex: '0 0 1px',
      width: '1px',
      height: '28px',
      background: 'rgba(41, 41, 45, 0.13)',
    });

    this.launcherInput = document.createElement('input');
    this.launcherInput.type = 'text';
    this.launcherInput.className = 'InteraOne-launcher-input';
    this.launcherInput.placeholder = 'Ask anything...';
    this.launcherInput.setAttribute('aria-label', 'Start a new conversation');
    Object.assign(this.launcherInput.style, {
      flex: '1 1 auto',
      minWidth: '0',
      height: '100%',
      border: '0',
      outline: '0',
      background: 'transparent',
      color: '#29292d',
      font: '400 15px/1.2 "DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      padding: '0',
      textAlign: 'left',
      textOverflow: 'ellipsis',
    });

    const sendButton = document.createElement('button');
    sendButton.type = 'button';
    sendButton.setAttribute('aria-label', 'Open chat');
    sendButton.innerHTML = `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.714 3.048a.498.498 0 0 0-.683.627l2.843 7.627a2 2 0 0 1 0 1.396l-2.842 7.627a.498.498 0 0 0 .682.627l18-8.5a.5.5 0 0 0 0-.904z"/><path d="M6 12h16"/></svg>`;
    Object.assign(sendButton.style, {
      width: '42px',
      height: '42px',
      borderRadius: '50%',
      border: '0',
      flex: '0 0 42px',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: '#ffffff',
      cursor: 'pointer',
      background: '#252528',
      boxShadow: 'none',
      padding: '0',
      transition: 'transform 0.18s ease, background 0.18s ease',
    });

    sendButton.addEventListener('mouseenter', () => {
      sendButton.style.transform = 'translateY(-1px)';
      sendButton.style.background = '#3b3b40';
    });
    sendButton.addEventListener('mouseleave', () => {
      sendButton.style.transform = 'translateY(0)';
      sendButton.style.background = '#252528';
    });
    sendButton.addEventListener('click', (event) => {
      event.stopPropagation();
      this.submitLauncherPrompt();
    });
    sendButton.addEventListener('mousedown', (event) => event.stopPropagation());

    this.launcherInput.addEventListener('click', (event) => {
      event.stopPropagation();
      if (this.hasStartedChat) {
        this.handleLauncherInputOpen();
      } else {
        this.showOutsideChips();
      }
    });
    this.launcherInput.addEventListener('focus', () => {
      this.cancelOutsideChipsHide();
      this.showOutsideChips();
    });
    this.launcherInput.addEventListener('blur', () => this.scheduleHideOutsideChips(0));
    this.launcherInput.addEventListener('mousedown', (event) => event.stopPropagation());
    this.launcherInput.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      event.stopPropagation();
      this.submitLauncherPrompt();
    });

    this.button.replaceChildren(brand, divider, this.launcherInput, sendButton);
    this.updateLauncherLogo();
  }

  private setButtonClosedChrome(): void {
    if (!this.button) return;
    this.button.classList.remove('vx-open');
    Object.assign(this.button.style, {
      width: 'min(600px, calc(100vw - 32px))',
      height: '54px',
      borderRadius: '999px',
      padding: '5px 6px 5px 14px',
    });
  }

  private setButtonOpenChrome(): void {
    if (!this.button) return;
    this.button.classList.add('vx-open');
    Object.assign(this.button.style, {
      width: 'min(600px, calc(100vw - 32px))',
      height: '54px',
      borderRadius: '999px',
      padding: '5px 6px 5px 14px',
    });
  }

  private submitLauncherPrompt(): void {
    const text = this.launcherInput?.value.trim() || '';
    if (!text) {
      this.hideOutsideChips();
      this.open();
      return;
    }

    this.hideOutsideChips();
    if (!this.state.isOpen) this.open();
    setTimeout(() => this._sendSuggestionToIframe(text), 600);
    if (this.launcherInput) this.launcherInput.value = '';
  }

  private handleLauncherInputOpen(): void {
    this.hideOutsideChips();
    this.open();
  }

  private isOutsideChipsTriggerActive(): boolean {
    return (
      this.isLauncherHovered
      || this.isOutsideChipsHovered
      || document.activeElement === this.launcherInput
    );
  }

  private cancelOutsideChipsHide(): void {
    if (this.outsideChipsHideTimer !== null) {
      window.clearTimeout(this.outsideChipsHideTimer);
      this.outsideChipsHideTimer = null;
    }
    if (this.outsideChipsExitTimer !== null) {
      window.clearTimeout(this.outsideChipsExitTimer);
      this.outsideChipsExitTimer = null;
    }
  }

  private scheduleHideOutsideChips(delayMs = 150): void {
    this.cancelOutsideChipsHide();
    if (delayMs <= 0) {
      if (!this.isOutsideChipsTriggerActive()) {
        this.hideOutsideChips(false);
      }
      return;
    }
    this.outsideChipsHideTimer = window.setTimeout(() => {
      this.outsideChipsHideTimer = null;
      if (!this.isOutsideChipsTriggerActive()) {
        this.hideOutsideChips(false);
      }
    }, delayMs);
  }

  private showOutsideChips(): void {
    this.cancelOutsideChipsHide();
    if (
      this.hasStartedChat
      || this.isPageScrolling
      || !this.pageVisible
      || this.state.isOpen
      || !this.outsideChipsContainer
      || !this.isOutsideChipsTriggerActive()
    ) return;

    // Focus and hover can fire during the same interaction. Do not restart a
    // reveal that is already running or replay one that is already visible.
    if (this.outsideChipsVisible) return;
    this.outsideChipsVisible = true;

    const chips = Array.from(this.outsideChipsContainer.children) as HTMLElement[];
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    chips.forEach((chip) => {
      chip.getAnimations().forEach((animation) => animation.cancel());
      chip.style.opacity = reduceMotion ? '1' : '0';
      chip.style.transform = reduceMotion
        ? 'translateY(0) scale(1)'
        : 'translateY(10px) scale(0.97)';
    });

    Object.assign(this.outsideChipsContainer.style, {
      display: 'flex',
      visibility: 'visible',
      opacity: '1',
      pointerEvents: 'auto',
      transform: 'translateX(var(--InteraOne-anchor-translate, -50%)) translateY(0)',
    });

    if (reduceMotion) return;

    // Reveal the suggestion nearest the launcher first, then cascade upward smoothly.
    this.outsideChipsRevealFrame = window.requestAnimationFrame(() => {
      this.outsideChipsRevealFrame = null;
      chips.slice().reverse().forEach((chip, index) => {
        chip.style.opacity = '1';
        chip.style.transform = 'translateY(0) scale(1)';
        chip.animate(
          [
            {
              opacity: 0,
              transform: 'translateY(10px) scale(0.97)',
            },
            {
              opacity: 1,
              transform: 'translateY(0) scale(1)',
            },
          ],
          {
            duration: 280,
            delay: index * 40,
            easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
            fill: 'backwards',
          },
        );
      });
    });
  }

  /** Keep launcher-level quick suggestions aligned with the iframe chat state. */
  setConversationStarted(started: boolean): void {
    this.hasStartedChat = started;
    if (this.launcherInput) {
      this.launcherInput.readOnly = started;
      this.launcherInput.value = '';
      this.launcherInput.placeholder = started ? 'Continue your conversation' : 'Ask anything...';
      this.launcherInput.setAttribute(
        'aria-label',
        started ? 'Continue current conversation' : 'Start a new conversation',
      );
    }

    if (started) {
      this.hideOutsideChips(true);
    } else {
      this.showOutsideChips();
    }
  }

  private hideOutsideChips(immediate = true): void {
    this.cancelOutsideChipsHide();
    if (!this.outsideChipsContainer) return;
    const wasVisible = this.outsideChipsVisible;
    this.outsideChipsVisible = false;

    if (this.outsideChipsRevealFrame !== null) {
      window.cancelAnimationFrame(this.outsideChipsRevealFrame);
      this.outsideChipsRevealFrame = null;
    }

    const chips = Array.from(this.outsideChipsContainer.children) as HTMLElement[];
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (immediate || !wasVisible || reduceMotion) {
      chips.forEach((chip) => {
        chip.getAnimations().forEach((animation) => animation.cancel());
        chip.style.opacity = '0';
        chip.style.transform = 'translateY(8px) scale(0.98)';
      });

      Object.assign(this.outsideChipsContainer.style, {
        display: 'none',
        visibility: 'hidden',
        opacity: '0',
        pointerEvents: 'none',
        transform: 'translateX(var(--InteraOne-anchor-translate, -50%)) translateY(6px)',
      });
      return;
    }

    // Smoothly cascade out top-to-bottom on mouse leave / blur.
    this.outsideChipsContainer.style.pointerEvents = 'none';
    chips.forEach((chip, index) => {
      chip.getAnimations().forEach((animation) => animation.cancel());
      chip.animate(
        [
          {
            opacity: 1,
            transform: 'translateY(0) scale(1)',
          },
          {
            opacity: 0,
            transform: 'translateY(8px) scale(0.98)',
          },
        ],
        {
          duration: 180,
          delay: index * 22,
          easing: 'cubic-bezier(0.4, 0, 1, 1)',
          fill: 'forwards',
        },
      );
    });

    const totalExitMs = 180 + Math.max(0, chips.length - 1) * 22 + 20;
    this.outsideChipsExitTimer = window.setTimeout(() => {
      this.outsideChipsExitTimer = null;
      if (this.outsideChipsVisible || !this.outsideChipsContainer) return;
      chips.forEach((chip) => {
        chip.getAnimations().forEach((animation) => animation.cancel());
        chip.style.opacity = '0';
        chip.style.transform = 'translateY(8px) scale(0.98)';
      });
      Object.assign(this.outsideChipsContainer.style, {
        display: 'none',
        visibility: 'hidden',
        opacity: '0',
        pointerEvents: 'none',
      });
    }, totalExitMs);
  }

  private hideFloatingLauncherForScroll(): void {
    if (this.state.isOpen || !this.button) return;
    Object.assign(this.button.style, {
      visibility: 'hidden',
      opacity: '0',
      pointerEvents: 'none',
      transform: 'translateX(var(--InteraOne-anchor-translate, -50%)) translateY(72px) scale(0.98)',
    });
    this.hideOutsideChips();
  }

  private restoreFloatingLauncherAfterScroll(): void {
    this.isPageScrolling = false;
    if (!this.pageVisible || this.state.isOpen || !this.button) return;

    Object.assign(this.button.style, {
      display: 'flex',
      visibility: 'visible',
      opacity: '0',
      pointerEvents: 'none',
      transform: 'translateX(var(--InteraOne-anchor-translate, -50%)) translateY(72px) scale(0.98)',
    });

    requestAnimationFrame(() => {
      if (!this.button || !this.pageVisible || this.state.isOpen || this.isPageScrolling) return;
      Object.assign(this.button.style, {
        opacity: '1',
        pointerEvents: 'auto',
        transform: 'translateX(var(--InteraOne-anchor-translate, -50%)) translateY(0) scale(1)',
      });
      this.showOutsideChips();
    });
  }

  private revealFloatingLauncherAfterClose(): void {
    if (!this.button || !this.pageVisible || this.state.isOpen) return;
    if (this.isPageScrolling) {
      this.hideFloatingLauncherForScroll();
      return;
    }

    Object.assign(this.button.style, {
      display: 'flex',
      visibility: 'visible',
      opacity: '0',
      pointerEvents: 'none',
      transform: 'translateX(var(--InteraOne-anchor-translate, -50%)) translateY(24px) scale(0.98)',
    });
    requestAnimationFrame(() => {
      if (!this.button || !this.pageVisible || this.state.isOpen || this.isPageScrolling) return;
      Object.assign(this.button.style, {
        opacity: '1',
        pointerEvents: 'auto',
        transform: 'translateX(var(--InteraOne-anchor-translate, -50%)) translateY(0) scale(1)',
      });
    });
  }

  private setupScrollBehavior(): void {
    if (this.scrollHandler) {
      window.removeEventListener('scroll', this.scrollHandler);
      window.removeEventListener('wheel', this.scrollHandler);
      window.removeEventListener('touchmove', this.scrollHandler);
      document.removeEventListener('scroll', this.scrollHandler, true);
    }

    this.scrollHandler = () => {
      if (this.state.isOpen) return;
      this.isPageScrolling = true;
      this.hideFloatingLauncherForScroll();
      if (this.scrollEndTimer !== null) window.clearTimeout(this.scrollEndTimer);
      this.scrollEndTimer = window.setTimeout(() => {
        this.scrollEndTimer = null;
        this.restoreFloatingLauncherAfterScroll();
      }, 180);
    };
    window.addEventListener('scroll', this.scrollHandler, { passive: true });
    window.addEventListener('wheel', this.scrollHandler, { passive: true });
    window.addEventListener('touchmove', this.scrollHandler, { passive: true });
    // Scroll events do not bubble. Capture them at the document so pages that
    // scroll inside a nested layout are handled as well as window scrolling.
    document.addEventListener('scroll', this.scrollHandler, { passive: true, capture: true });
  }

  private getDockExpandedSize(): { width: number; height: number } {
    const size = this.customSize || { width: 720, height: 520 };
    return {
      width: Math.min(size.width, 760),
      height: Math.min(size.height, 520),
    };
  }

  private applyDockCollapsedChrome(): void {
    if (!this.dockContainer) return;

    Object.assign(this.dockContainer.style, {
      top: 'auto',
      right: 'auto',
      left: '50%',
      width: 'min(600px, calc(100vw - 32px))',
      maxWidth: 'calc(100vw - 32px)',
      height: '54px',
      bottom: '14px',
      borderRadius: '999px',
      transform: 'translateX(var(--InteraOne-anchor-translate, -50%)) translateY(0) scale(1)',
      opacity: '0',
      pointerEvents: 'none',
      overflow: 'hidden',
    });
    this.applyHorizontalAnchor(this.dockContainer);
    if (this.iframe) this.iframe.style.borderRadius = '999px';
  }

  private applyDockExpandedChrome(): void {
    if (!this.dockContainer) return;

    if (this.isFullscreen() || this.isMobileSheet()) {
      Object.assign(this.dockContainer.style, {
        width: '100vw',
        maxWidth: 'none',
        height: '100dvh',
        top: '0',
        right: '0',
        bottom: '0',
        left: '0',
        borderRadius: '0',
        transform: 'none',
        opacity: '1',
        pointerEvents: 'auto',
      });
      if (this.iframe) this.iframe.style.borderRadius = '0';
      return;
    }

    const size = this.getDockExpandedSize();
    Object.assign(this.dockContainer.style, {
      width: `${size.width}px`,
      maxWidth: 'calc(100vw - 40px)',
      height: `min(${size.height}px, calc(100dvh - 120px))`,
      bottom: '14px',
      borderRadius: '16px 16px 0 0',
      transform: 'translateX(var(--InteraOne-anchor-translate, -50%)) translateY(0) scale(1)',
      opacity: '1',
      pointerEvents: 'auto',
    });
    this.applyHorizontalAnchor(this.dockContainer);
    if (this.iframe) this.iframe.style.borderRadius = '16px 16px 0 0';
  }

  private applyHostDockSpacing(width: number): void {
    const html = document.documentElement;
    if (!html) return;

    if (!this.state.isOpen) return;

    const effectiveWidth = this.isMobileSheet() ? 0 : width;

    if (this.hostWidth === null) {
      this.hostWidth = html.style.width || '';
      this.hostTransition = html.style.transition || '';
      this.hostOverflowX = html.style.overflowX || '';
    }

    if (effectiveWidth > 0) {
      html.style.width = `calc(100vw - ${effectiveWidth}px)`;
      html.style.overflowX = 'hidden';

      const baseTransition = this.hostTransition || '';
      const widthTransition = 'width 0.24s ease-in-out';
      html.style.transition = baseTransition
        ? `${baseTransition}, ${widthTransition}`
        : widthTransition;
      html.style.boxSizing = 'border-box';
    }

    if (this.dockContainer) {
      this.dockContainer.style.right = '0px';
    }
  }

  private restoreHostDockSpacing(): void {
    const html = document.documentElement;
    if (!html || this.hostWidth === null) return;

    html.style.width = this.hostWidth;

    if (this.hostTransition !== null) {
      html.style.transition = this.hostTransition;
    }
    if (this.hostOverflowX !== null) {
      html.style.overflowX = this.hostOverflowX;
    }

    // Reset so the next open captures fresh values
    this.hostWidth = null;
  }


  /**
   * Create and mount chat button
   */
  createButton(): HTMLElement {
    this.ensureHostFonts();
    this.ensureHostLauncherStyles();
    document.getElementById('InteraOne-chat-button')?.remove();
    document.getElementById('InteraOne-outside-chips')?.remove();

    this.button = document.createElement('div');
    this.button.id = 'InteraOne-chat-button';
    this.button.setAttribute('role', 'search');
    this.button.setAttribute('aria-label', this.getLauncherLabel());
    this.button.setAttribute('title', this.getLauncherTitle());

    this.renderButtonIdleContent();

    Object.assign(this.button.style, {
      position: 'fixed',
      bottom: '14px',
      right: 'auto',
      left: '50%',
      width: 'min(600px, calc(100vw - 32px))',
      height: '54px',
      borderRadius: '999px',
      background: '#f4f2f1',
      boxShadow: 'none',
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      color: '#29292d',
      zIndex: '2147483646', // Maximum safe z-index
      transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
      transform: 'translateX(var(--InteraOne-anchor-translate, -50%)) translateY(18px) scale(0.98)',
      opacity: '0',
      border: '1px solid rgba(38, 38, 42, 0.1)',
      outline: 'none',
      overflow: 'hidden',
      padding: '5px 6px 5px 14px',
      gap: '10px',
      // Prevent text/element selection on double-click or drag over the button
      userSelect: 'none',
      WebkitUserSelect: 'none',
      backdropFilter: 'none',
      WebkitBackdropFilter: 'none',
      fontFamily: '"DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    });
    this.button.style.setProperty('--InteraOne-brand', this.getBrandColor());
    this.applyHorizontalAnchor(this.button);

    // Hover effects
    this.button.addEventListener('mouseenter', () => {
      this.isLauncherHovered = true;
      this.cancelOutsideChipsHide();
      if (!this.state.isOpen && this.button) {
        this.button.style.transform = 'translateX(var(--InteraOne-anchor-translate, -50%)) translateY(-1px) scale(1)';
        this.button.style.boxShadow = '0 6px 20px rgba(0, 0, 0, 0.14)';
        this.showOutsideChips();
      }
    });

    this.button.addEventListener('mouseleave', () => {
      this.isLauncherHovered = false;
      if (!this.state.isOpen && this.button) {
        this.button.style.transform = 'translateX(var(--InteraOne-anchor-translate, -50%)) translateY(0) scale(1)';
        this.button.style.boxShadow = 'none';
        this.scheduleHideOutsideChips();
      }
    });

    this.button.addEventListener('click', () => this.handleLauncherInputOpen());

    // Prevent the host page from getting a blue selection highlight when the
    // user double-clicks the button (selectstart fires before the browser
    // marks anything as selected, so cancelling it is zero-risk).
    this.button.addEventListener('mousedown', (e) => e.preventDefault());
    this.button.addEventListener('selectstart', (e) => e.preventDefault());
    this.outsideClickHandler = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (Date.now() < this.ignoreOutsideClicksUntil) return;
      if (this.state.isOpen) {
        if (this.dockContainer?.contains(target)) return;
        this.close();
        return;
      }
    };
    document.addEventListener('click', this.outsideClickHandler);

    document.body.appendChild(this.button);

    // Animate in
    requestAnimationFrame(() => {
      if (this.button) {
        this.setButtonClosedChrome();
        this.button.style.transform = 'translateX(var(--InteraOne-anchor-translate, -50%)) translateY(0) scale(1)';
        this.button.style.opacity = '1';
      }
    });
    this.renderOutsideChips();
    this.setupScrollBehavior();
    return this.button;
  }

  /**
   * Render floating chips above the launcher button for suggestions with showOutside=true.
   * Called after createButton(). Hidden when widget is open.
   */
  private renderOutsideChips(): void {
    const configured = (this.config.suggestions || []).filter((s) => Boolean(s?.text?.trim()));
    const outside = configured.length > 0
      ? configured.filter((s) => s.showOutside)
      : DEFAULT_OUTSIDE_SUGGESTIONS;
    if (outside.length === 0) return;

    const horizontalPosition = this.getHorizontalPosition();
    const alignRight = horizontalPosition === 'bottom-right';

    this.outsideChipsContainer = document.createElement('div');
    this.outsideChipsContainer.id = 'InteraOne-outside-chips';
    Object.assign(this.outsideChipsContainer.style, {
      position: 'fixed',
      bottom: '68px',
      paddingBottom: '12px',
      paddingLeft: alignRight ? '0px' : '4px',
      paddingRight: alignRight ? '4px' : '0px',
      boxSizing: 'border-box',
      right: 'auto',
      left: '50%',
      display: 'none',
      flexDirection: 'column',
      alignItems: alignRight ? 'flex-end' : 'flex-start',
      gap: '7px',
      zIndex: '2147483644',
      transform: 'translateX(var(--InteraOne-anchor-translate, -50%))',
      width: 'min(600px, calc(100vw - 32px))',
      visibility: 'hidden',
      opacity: '0',
      pointerEvents: 'none',
    });
    this.outsideChipsContainer.addEventListener('mouseenter', () => {
      this.isOutsideChipsHovered = true;
      this.cancelOutsideChipsHide();
    });
    this.outsideChipsContainer.addEventListener('mouseleave', () => {
      this.isOutsideChipsHovered = false;
      this.scheduleHideOutsideChips();
    });
    this.applyHorizontalAnchor(this.outsideChipsContainer);

    outside.forEach((s) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.textContent = s.text;
      Object.assign(chip.style, {
        background: 'rgba(72, 72, 74, 0.62)',
        color: '#ffffff',
        border: '1px solid rgba(255, 255, 255, 0.16)',
        borderRadius: '999px',
        padding: '9px 16px',
        fontSize: '13.5px',
        lineHeight: '1.3',
        fontWeight: '500',
        letterSpacing: '-0.01em',
        textAlign: 'left',
        cursor: 'pointer',
        boxShadow: '0 4px 14px rgba(0, 0, 0, 0.14), 0 1px 2px rgba(0, 0, 0, 0.08)',
        whiteSpace: 'normal',
        width: 'fit-content',
        maxWidth: 'min(420px, calc(100vw - 48px))',
        overflow: 'visible',
        transition: 'background 0.18s ease, border-color 0.18s ease, transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.18s ease',
        fontFamily: '"DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        display: 'inline-flex',
        alignItems: 'center',
        backdropFilter: 'blur(16px) saturate(1.2)',
        WebkitBackdropFilter: 'blur(16px) saturate(1.2)',
        wordBreak: 'break-word',
        pointerEvents: 'auto',
      });
      chip.addEventListener('mouseenter', () => {
        chip.style.background = 'rgba(56, 56, 60, 0.78)';
        chip.style.color = '#ffffff';
        chip.style.borderColor = 'rgba(255, 255, 255, 0.28)';
        chip.style.transform = 'translateY(-1px)';
        chip.style.boxShadow = '0 8px 20px rgba(0, 0, 0, 0.2), 0 1px 3px rgba(0, 0, 0, 0.12)';
      });
      chip.addEventListener('mouseleave', () => {
        chip.style.background = 'rgba(72, 72, 74, 0.62)';
        chip.style.color = '#ffffff';
        chip.style.borderColor = 'rgba(255, 255, 255, 0.16)';
        chip.style.transform = 'translateY(0)';
        chip.style.boxShadow = '0 4px 14px rgba(0, 0, 0, 0.14), 0 1px 2px rgba(0, 0, 0, 0.08)';
      });
      chip.addEventListener('click', (event) => {
        event.stopPropagation();
        this.hideOutsideChips();
        // Open the widget, then send the suggestion via postMessage to iframe
        if (!this.state.isOpen) {
          this.open();
          // Give iframe time to be ready, then send text
          setTimeout(() => this._sendSuggestionToIframe(s.text), 600);
        } else {
          this._sendSuggestionToIframe(s.text);
        }
      });
      chip.addEventListener('mousedown', (event) => {
        // Keep the input focused until the chip's click handler runs.
        event.preventDefault();
        event.stopPropagation();
      });
      this.outsideChipsContainer!.appendChild(chip);
    });

    document.body.appendChild(this.outsideChipsContainer);
    this.showOutsideChips();
  }

  /** Post the suggestion text to the iframe so it fills + sends the message. */
  private _sendSuggestionToIframe(text: string): void {
    if (this.iframe?.contentWindow) {
      this.iframe.contentWindow.postMessage(
        { type: 'SUGGESTION_CLICK', version: '1', payload: { text } },
        '*',
      );
    }
  }

  /**
   * Create iframe widget
   */
  createIframe(src: string): HTMLIFrameElement {
    document.getElementById('InteraOne-widget-dock')?.remove();
    document.getElementById('InteraOne-widget-iframe')?.remove();

    this.iframe = document.createElement('iframe');
    this.iframe.id = 'InteraOne-widget-iframe';
    this.iframe.src = src;
    this.iframe.allow = 'microphone; camera';
    this.iframe.setAttribute('title', 'InteraOne Chat Widget');
    // Use sandbox for security - allow scripts, forms, popups, and same-origin (for localStorage)
    this.iframe.setAttribute('sandbox', 'allow-scripts allow-forms allow-popups allow-same-origin');

    this.dockContainer = document.createElement('div');
    this.dockContainer.id = 'InteraOne-widget-dock';
    Object.assign(this.dockContainer.style, {
      position: 'fixed',
      top: 'auto',
      right: 'auto',
      bottom: '14px',
      left: '50%',
      width: '720px',
      maxWidth: 'calc(100vw - 40px)',
      height: 'min(520px, calc(100dvh - 120px))',
      zIndex: '2147483647',
      transform: 'translateX(var(--InteraOne-anchor-translate, -50%)) translateY(0) scale(1)',
      transformOrigin: 'bottom center',
      opacity: '0',
      transition: DOCK_TRANSITION,
      pointerEvents: 'none',
      border: 'none',
      borderRadius: '999px',
      background: 'transparent',
      boxShadow: '0 18px 54px rgba(15, 23, 42, 0.26)',
      overflow: 'hidden',
    });
    this.applyHorizontalAnchor(this.dockContainer);

    Object.assign(this.iframe.style, {
      position: 'relative',
      width: '100%',
      height: '100%',
      border: 'none',
      borderRadius: '999px',
      boxShadow: 'none',
      overflow: 'hidden',
      background: 'transparent',
      display: 'block',
      // Prevent the host page from getting a selection highlight when the
      // user double-clicks inside the iframe area.
      userSelect: 'none',
      WebkitUserSelect: 'none',
    });

    if (this.dockContainer) {
      this.dockContainer.appendChild(this.iframe);
      document.body.appendChild(this.dockContainer);
    } else {
      document.body.appendChild(this.iframe);
    }
    this.setupResponsive();

    return this.iframe;
  }

  /**
   * Apply an explicit iframe size requested by the child widget UI.
   */
  resizeFromIframe(width: number, height: number, centered = false): void {
    if (!this.iframe) return;
    if (!Number.isFinite(width) || !Number.isFinite(height)) return;

    this.customSize = {
      width: Math.max(360, Math.round(width)),
      height: Math.max(420, Math.round(height)),
    };
    this.applyResponsiveLayout();
  }

  /**
   * Toggle widget open/close
   */
  toggle(): void {
    if (!this.pageVisible) return;

    if (this.state.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  /**
   * Open widget
   */
  open(): void {
    if (!this.pageVisible) return;
    if (!this.iframe) return;
    if (this.mobileCloseTimer !== null) {
      window.clearTimeout(this.mobileCloseTimer);
      this.mobileCloseTimer = null;
    }
    if (this.outsideChipsRevealFrame !== null) {
      window.cancelAnimationFrame(this.outsideChipsRevealFrame);
      this.outsideChipsRevealFrame = null;
    }
    this.cancelOutsideChipsHide();
    this.isLauncherHovered = false;
    this.isOutsideChipsHovered = false;

    if (this.state.isOpen) {
      if (this.button) {
        Object.assign(this.button.style, {
          display: 'none',
          visibility: 'hidden',
          opacity: '0',
          pointerEvents: 'none',
          transform: 'translateX(var(--InteraOne-anchor-translate, -50%)) translateY(16px) scale(0.98)',
        });
      }
      this.hideOutsideChips();
      if (this.dockContainer) {
        this.dockContainer.style.display = 'block';
        this.applyDockExpandedChrome();
      }
      return;
    }

    this.state.isOpen = true;
    this.playOpenSound();
    this.ignoreOutsideClicksUntil = Date.now() + 250;
    if (this.dockContainer) {
      this.dockContainer.style.display = 'block';
      if (this.isMobileSheet()) {
        // Establish full-screen geometry before the first visible frame. This
        // avoids morphing the 48px launcher pill into a large rounded skeleton.
        this.dockContainer.style.transition = 'none';
        this.applyDockExpandedChrome();
        Object.assign(this.dockContainer.style, {
          opacity: '0',
          pointerEvents: 'none',
          transform: 'translateY(20px)',
        });
        void this.dockContainer.offsetHeight;
        this.dockContainer.style.transition = DOCK_TRANSITION;
      } else {
        this.applyDockCollapsedChrome();
        this.dockContainer.style.opacity = '1';
      }
    }

    if (this.button) {
      this.setButtonOpenChrome();
      Object.assign(this.button.style, {
        transform: 'translateX(var(--InteraOne-anchor-translate, -50%)) translateY(16px) scale(0.98)',
        opacity: '0',
        visibility: 'hidden',
        pointerEvents: 'none',
        display: 'none',
      });
      this.button.setAttribute('aria-label', 'Close chat');
      this.button.setAttribute('title', 'Close chat');
    }

    requestAnimationFrame(() => {
      this.applyDockExpandedChrome();
    });

    // Hide outside chips while widget is open.
    this.hideOutsideChips();

    if (this.onToggle) this.onToggle(true);
  }

  /**
   * Close widget
   */
  close(): void {
    if (!this.iframe) return;

    if (this.mobileCloseTimer !== null) {
      window.clearTimeout(this.mobileCloseTimer);
      this.mobileCloseTimer = null;
    }
    if (this.outsideChipsRevealFrame !== null) {
      window.cancelAnimationFrame(this.outsideChipsRevealFrame);
      this.outsideChipsRevealFrame = null;
    }
    const isMobile = this.isMobileSheet();
    this.state.isOpen = false;
    this.activePanelWidth = null;

    if (this.button) {
      this.setButtonClosedChrome();
      if (isMobile) {
        Object.assign(this.button.style, {
          display: 'none',
          visibility: 'hidden',
          opacity: '0',
          pointerEvents: 'none',
        });
      } else {
        Object.assign(this.button.style, {
          transform: 'translateX(var(--InteraOne-anchor-translate, -50%)) translateY(0) scale(1)',
          opacity: '1',
          visibility: 'visible',
          pointerEvents: 'auto',
          display: this.pageVisible ? 'flex' : 'none',
        });
      }
      this.button.setAttribute('aria-label', this.getLauncherLabel());
      this.button.setAttribute('title', this.getLauncherTitle());
    }
    if (!isMobile && this.isPageScrolling) this.hideFloatingLauncherForScroll();

    // Animate widget out
    if (this.dockContainer) {
      if (isMobile) {
        // Lock in a fully open frame before starting the exit. Mobile browsers
        // can otherwise coalesce the state changes and skip the transition.
        this.dockContainer.style.transition = 'none';
        this.applyDockExpandedChrome();
        Object.assign(this.dockContainer.style, {
          opacity: '1',
          pointerEvents: 'none',
          transform: 'translateY(0)',
        });
        void this.dockContainer.offsetHeight;
        this.dockContainer.style.transition = 'transform 0.36s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.3s ease';
        requestAnimationFrame(() => {
          if (this.state.isOpen || !this.dockContainer) return;
          Object.assign(this.dockContainer.style, {
            opacity: '0',
            transform: 'translateY(100%)',
          });
        });
        this.mobileCloseTimer = window.setTimeout(() => {
          this.mobileCloseTimer = null;
          if (this.state.isOpen || !this.dockContainer) return;
          this.dockContainer.style.transition = 'none';
          this.applyDockCollapsedChrome();
          void this.dockContainer.offsetHeight;
          this.dockContainer.style.transition = DOCK_TRANSITION;
          this.revealFloatingLauncherAfterClose();
        }, 380);
      } else {
        this.applyDockCollapsedChrome();
      }
    }

    if (!isMobile) this.showOutsideChips();

    if (this.onToggle) this.onToggle(false);
  }

  setPageVisibility(isVisible: boolean): void {
    this.pageVisible = isVisible;

    if (!isVisible) {
      this.isLauncherHovered = false;
      this.isOutsideChipsHovered = false;
      if (this.state.isOpen) this.close();
      if (this.button) this.button.style.display = 'none';
      this.hideOutsideChips();
      if (this.dockContainer) this.dockContainer.style.display = 'none';
      return;
    }

    if (this.dockContainer) this.dockContainer.style.display = 'block';

    // Re-apply dock spacing and visibility if the widget is already open —
    // SPA navigations can change scroll/layout state which desyncs the squeeze,
    // and the dock container's opacity/transform may need to be reasserted.
    if (this.state.isOpen) {
      if (this.dockContainer) {
        this.applyDockExpandedChrome();
      }
    }

    if (!this.state.isOpen && this.button) {
      if (this.isPageScrolling) {
        this.hideFloatingLauncherForScroll();
      } else {
        Object.assign(this.button.style, {
          display: 'flex',
          opacity: '1',
          visibility: 'visible',
          transform: 'translateX(var(--InteraOne-anchor-translate, -50%)) translateY(0) scale(1)',
          pointerEvents: 'auto',
        });
      }
    }
    if (!this.state.isOpen) this.showOutsideChips();
  }

  /**
   * Setup responsive behavior
   */
  private setupResponsive(): void {
    this.resizeHandler = () => this.applyResponsiveLayout();
    window.addEventListener('resize', this.resizeHandler);
    this.applyResponsiveLayout();
  }

  private applyResponsiveLayout(): void {
    if (!this.iframe) return;

    if (this.isFullscreen() || this.isMobileSheet()) {
      if (this.mobileCloseTimer !== null) return;
      if (this.dockContainer) {
        if (this.state.isOpen) {
          this.applyDockExpandedChrome();
        } else {
          Object.assign(this.dockContainer.style, {
            right: 'auto',
            left: '50%',
            top: 'auto',
            bottom: '14px',
            marginLeft: '0',
            background: 'transparent',
          });
          this.applyDockCollapsedChrome();
        }
      }
      if (this.iframe) {
        this.iframe.style.borderRadius = this.state.isOpen ? '0' : '999px';
      }
      return;
    }

    if (this.dockContainer) {
      const size = this.customSize || { width: 720, height: 520 };
      Object.assign(this.dockContainer.style, {
        width: `${Math.min(size.width, 760)}px`,
        maxWidth: 'calc(100vw - 40px)',
        height: `min(${Math.min(size.height, 520)}px, calc(100dvh - 120px))`,
        right: 'auto',
        left: '50%',
        top: 'auto',
        bottom: '14px',
        marginLeft: '0',
        border: 'none',
        borderRadius: this.state.isOpen ? '16px 16px 0 0' : '999px',
        background: 'transparent',
        overflow: 'hidden',
      });
      this.applyHorizontalAnchor(this.dockContainer);
      if (this.state.isOpen) this.applyDockExpandedChrome();
      else this.applyDockCollapsedChrome();
    }
    if (this.iframe) {
      this.iframe.style.borderRadius = this.state.isOpen ? '16px 16px 0 0' : '999px';
    }
  }

  private getPanelWidth(): number {
    // Use the locked width while the panel is open to avoid jitter from
    // scrollbar-induced innerWidth changes.
    if (this.activePanelWidth !== null) return this.activePanelWidth;
    return Math.round(window.innerWidth * 0.25);
  }

  /**
   * Set toggle callback
   */
  onToggleChange(callback: (isOpen: boolean) => void): void {
    this.onToggle = callback;
  }



  /**
   * Cleanup
   */
  destroy(): void {
    if (this.resizeHandler) {
      window.removeEventListener('resize', this.resizeHandler);
      this.resizeHandler = null;
    }
    if (this.scrollHandler) {
      window.removeEventListener('scroll', this.scrollHandler);
      window.removeEventListener('wheel', this.scrollHandler);
      window.removeEventListener('touchmove', this.scrollHandler);
      document.removeEventListener('scroll', this.scrollHandler, true);
      this.scrollHandler = null;
    }
    if (this.scrollEndTimer !== null) {
      window.clearTimeout(this.scrollEndTimer);
      this.scrollEndTimer = null;
    }
    if (this.mobileCloseTimer !== null) {
      window.clearTimeout(this.mobileCloseTimer);
      this.mobileCloseTimer = null;
    }
    if (this.outsideChipsRevealFrame !== null) {
      window.cancelAnimationFrame(this.outsideChipsRevealFrame);
      this.outsideChipsRevealFrame = null;
    }
    this.cancelOutsideChipsHide();
    this.isLauncherHovered = false;
    this.isOutsideChipsHovered = false;
    if (this.outsideClickHandler) {
      document.removeEventListener('click', this.outsideClickHandler);
      this.outsideClickHandler = null;
    }
    if (this.openSoundContext) {
      void this.openSoundContext.close().catch(() => undefined);
      this.openSoundContext = null;
    }
    if (this.button) this.button.remove();
    if (this.outsideChipsContainer) this.outsideChipsContainer.remove();
    if (this.iframe) this.iframe.remove();
    if (this.dockContainer) this.dockContainer.remove();
    this.restoreHostDockSpacing();
    this.button = null;
    this.launcherInput = null;
    this.outsideChipsContainer = null;
    this.iframe = null;
    this.dockContainer = null;
  }
}
