import { ChangeDetectorRef, Component, ElementRef, OnDestroy, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { inject as injectAnalytics } from '@vercel/analytics';
import { injectSpeedInsights } from '@vercel/speed-insights';
import { CREW, Cursors, startCursors } from './cursors';

type Tab = 'Experience' | 'Skills' | 'Projects';
interface Item { title: string; meta?: string; body?: string; tags?: string[]; url?: string; details?: { title: string; body: string }[] }

@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class AppComponent implements OnDestroy {
  readonly name = 'Ansh';
  readonly crew = CREW;
  readonly speeds = [0.25, 0.5, 1, 2, 4];
  readonly roles = CREW.slice(1); // the cursors are my hats
  readonly email = 'anshdpsg@gmail.com';
  readonly about =
    "Product-minded software engineer and CS undergrad at SRM IST (B.Tech, CGPA 9.3, graduating 2027). I take products from user problem to launch: at i2iCore I turned a failing WhatsApp billing bot into an AI agent used by 160 channel partners, shipped 3 mobile apps and defined the company's first ML product. IEEE-published, hackathon winner, and available full-time from April 2027.";
  readonly tabs: Tab[] = ['Experience', 'Skills', 'Projects'];
  readonly work: Record<Tab, Item[]> = {
    Experience: [
      {
        title: 'Software Developer Intern',
        meta: 'i2iCore Technologies · Feb 2025 — now · Remote',
        body: "B2B OSS/BSS, CRM and helpdesk software for Indian ISPs. Turned a failing WhatsApp billing bot into an AI agent used by 160 channel partners, shipped 3 mobile apps and defined the company's first ML product.",
        details: [
          {
            title: 'WhatsApp AI billing agent',
            body: "Rebuilt a bot that broke on any off-script message as a tool-calling AI agent, live for 3+ ISP tenants and 160 channel partners. A wallet top-up went from 4 pages and a payment redirect to one message, and renewals take 3–4, in any Indian language, by text or voice. Cut AI running costs ~90%, and designed it so it can't move money or expose another partner's customers even if manipulated.",
          },
          {
            title: 'Churn prediction',
            body: "Picked churn prediction as the company's first model and defined what operators see: each at-risk subscriber's risk, the reasons and a retention action. Designed the model service and an operator dashboard for accuracy, rollbacks and scheduled training, with a CPU-capped mode for retraining in working hours. In testing on tenant staging servers.",
          },
          {
            title: 'Mobile apps',
            body: 'Launched 3 cross-platform apps, a primary app and 2 white-label versions for client brands, with 300+ downloads in the first month. Prioritized launch features with customers, owned closed testing and releases, and designed an architecture to port the Next.js web apps to native iOS and Android.',
          },
          {
            title: 'MCP integration',
            body: 'Researched the Model Context Protocol and presented a phased plan for adding it to the product stack, aligning 2 engineers on development and testing. Phase 1, covering the CRM end to end, is in development.',
          },
        ],
      },
    ],
    Skills: [
      { title: 'Product', tags: ['Customer discovery', 'P0/P1/P2 prioritization', 'Specs & PRDs', 'Competitive analysis', 'Roadmapping', 'Release management', 'A/B testing'] },
      { title: 'AI / ML', tags: ['LLM agents', 'Tool calling', 'Spring AI', 'DeepSeek', 'Mistral', 'Speech-to-text', 'Prompt engineering', 'AI cost optimization', 'Claude Code'] },
      { title: 'Engineering', tags: ['Java', 'Spring Boot', 'TypeScript', 'Swift', 'React Native', 'Angular', 'Next.js', 'PostgreSQL', 'MongoDB', 'MySQL', 'Linux', 'Nginx', 'GitHub Actions', 'OAuth2 / JWT'] },
    ],
    Projects: [
      {
        title: 'Spoon',
        meta: 'Native Git client for macOS · in development',
        body: 'Open-source. Benchmarked Fork, GitKraken, Tower and 6 more tools, ranked demand from public feature trackers, and built the signature feature around a gap the leader declined to fill: Repository Groups, syncing many repos at once with per-repo safety checks and undo.',
        tags: ['Swift', 'macOS', 'GitHub Actions'],
        url: 'https://github.com/AnshEzhava/Spoon',
      },
      {
        title: 'Lyfe Game',
        meta: 'Real-time multiplayer market simulation',
        body: "Players earn wages, trade stocks and launch IPOs in a live economy. A pricing engine, trade cooldowns and a 10% cap on any one trade's price impact keep it fair; LLM-written news moves prices 3–7% and reins in runaway stocks.",
        tags: ['Angular', 'Spring Boot', 'MongoDB', 'WebSockets', 'Mistral AI'],
        url: 'https://lyfe.devbx.in',
      },
      {
        title: 'Client-side vs server-side databases',
        meta: 'IEEE ICACRS 2025 · co-author & presenter',
        body: 'A comparative analysis benchmarking latency, sync overhead and scalability. Co-authored and presented online.',
        url: 'https://doi.org/10.1109/ICACRS67045.2025.11324165',
      },
    ],
  };
  readonly tab = signal<Tab>('Experience'); // the pressed tab, updates at once
  readonly shown = signal<Tab>('Experience'); // the items on the canvas, swapped when a cursor deletes the old ones
  readonly open = signal(false); // the experience tile's details
  readonly links = [
    { label: 'GitHub', url: 'https://github.com/AnshEzhava' },
    { label: 'LinkedIn', url: 'https://www.linkedin.com/in/anshbaiju' },
    { label: 'Instagram', url: 'https://www.instagram.com/anshbaiju' },
  ];

  readonly toast = signal('');
  private toastTimer?: ReturnType<typeof setTimeout>;
  private canvas = viewChild.required<ElementRef<HTMLElement>>('canvas');
  private layer = viewChild.required<ElementRef<HTMLElement>>('layer');
  protected cursors?: Cursors;
  private cdr = inject(ChangeDetectorRef);

  constructor() {
    injectAnalytics();
    injectSpeedInsights();
    afterNextRender(() => {
      this.cursors = startCursors(this.canvas().nativeElement, this.layer().nativeElement);
    });
  }

  ngOnDestroy() {
    this.cursors?.destroy();
  }

  pick(t: Tab) {
    if (t === this.tab()) return;
    this.tab.set(t);
    // Synchronous render, so the cursors can measure the new items right away.
    const show = () => {
      this.shown.set(t);
      this.cdr.detectChanges();
    };
    if (this.cursors) this.cursors.swap(show);
    else show();
  }

  toggle() {
    const flip = () => {
      this.open.update((o) => !o);
      this.cdr.detectChanges();
    };
    if (this.cursors) this.cursors.reflow(flip);
    else flip();
  }

  async copyEmail() {
    try {
      await navigator.clipboard.writeText(this.email);
      this.flash('Email copied to clipboard!');
    } catch {
      this.flash(this.email);
    }
  }

  private flash(message: string) {
    this.toast.set(message);
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(''), 3000);
  }
}
