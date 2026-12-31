import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, GitBranch } from 'lucide-react';
import { BenchmarkLab } from '@/components/benchmark-lab';
import { InstallTabs } from '@/components/install-tabs';
import { ScrollReveal } from '@/components/scroll-reveal';
import { WorkflowTabs } from '@/components/workflow-tabs';
import { withBasePath } from '@/lib/base-path';

const repositoryUrl = 'https://github.com/codex-mohan/branchcut';

const capabilities = [
  {
    title: 'Find files and directories',
    description: 'Search names with plain text, globs, or regex. Combine multiple patterns with exclusions, then filter by type, extension, depth, size, or modification time.',
    href: '/docs/guides/everyday-search',
    link: 'File search and filters',
  },
  {
    title: 'Search inside selected files',
    description: 'Use literal or line-oriented regex matching with context lines, whole-word matching, and case controls. Search filtered files or read from stdin.',
    href: '/docs/guides/content-search',
    link: 'Content search',
  },
  {
    title: 'Prune the directory tree',
    description: 'Start from a literal prefix when possible, respect nested Git ignore rules when enabled, and stop traversal once an unsorted result limit is reached.',
    href: '/docs/guides/ignore-and-hidden',
    link: 'Ignore and hidden paths',
  },
  {
    title: 'Inspect the query plan',
    description: 'Use --explain to inspect the plan, --why to see why a path is included or excluded, and --stats to count the directories opened and entries inspected.',
    href: '/docs/guides/query-planning',
    link: 'Query planning and diagnostics',
  },
  {
    title: 'Use results in scripts',
    description: 'Stream JSON Lines or NUL-delimited paths. Run a command for each match or in batches, with native paths passed as separate arguments.',
    href: '/docs/guides/output-and-exec',
    link: 'Output and command execution',
  },
  {
    title: 'Embed the Rust engine',
    description: 'Compile a typed query and reuse it to stream results. Native Python and Node.js bindings are available from source, with TypeScript declarations for Node.js.',
    href: '/docs/tutorials/rust-library',
    link: 'Rust library',
  },
];

export default function HomePage() {
  return (
    <main className="bc-landing">
      <section className="bc-hero" aria-labelledby="hero-title">
        <div className="bc-hero-copy">
          <h1 id="hero-title">
            Find the files.
            <span>Skip the work.</span>
          </h1>
          <p>
            Branchcut is a filesystem query engine for the terminal. It compiles
            globs, ignore rules, metadata filters, and stopping conditions into
            one traversal plan that can skip directories before opening them.
          </p>
          <div className="bc-hero-actions">
            <Link className="bc-primary-action" href="/docs/getting-started/installation">
              Install Branchcut <ArrowRight aria-hidden="true" />
            </Link>
            <a className="bc-secondary-action" href="#features">Explore features</a>
          </div>
        </div>

        <div className="bc-install-stage">
          <div className="bc-install-window">
            <div className="bc-install-window-bar">
              <span className="bc-window-controls" aria-hidden="true"><i /><i /><i /></span>
              <span>install · branchcut</span>
              <b>ready</b>
            </div>
            <InstallTabs />
            <div className="bc-install-facts">
              <span>Rust 2024</span>
              <span>Windows · Linux · macOS</span>
              <span>Zero core crates</span>
            </div>
          </div>
        </div>
      </section>

      <section className="bc-feature-section" id="features" aria-labelledby="features-title">
        <div className="bc-capabilities">
          <header className="bc-feature-heading">
            <h2 id="features-title">What Branchcut can do</h2>
            <Link className="bc-secondary-action" href="/docs/reference/feature-status">
              Full feature reference <ArrowRight aria-hidden="true" />
            </Link>
          </header>
          <ul className="bc-capability-grid">
            {capabilities.map((feature) => (
              <li key={feature.title}>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
                <Link href={feature.href}>{feature.link} <ArrowRight aria-hidden="true" /></Link>
              </li>
            ))}
          </ul>
        </div>
        <WorkflowTabs />
      </section>

      <section className="bc-performance-section" id="performance" aria-label="Performance comparison">
        <BenchmarkLab />
      </section>

      <section className="bc-close" aria-labelledby="close-title">
        <div className="bc-close-mark" aria-hidden="true">
          <Image
            src={withBasePath('/branchcut-icon.svg')}
            alt=""
            width={88}
            height={48}
          />
        </div>
        <div>
          <h2 id="close-title">Point Branchcut at the tree.</h2>
          <p>Start with one filename or compile the whole query.</p>
        </div>
        <div className="bc-close-actions">
          <Link className="bc-primary-action" href="/docs/getting-started/installation">
            Install <ArrowRight aria-hidden="true" />
          </Link>
          <a className="bc-secondary-action" href={repositoryUrl}>
            <GitBranch aria-hidden="true" /> Source
          </a>
        </div>
      </section>

      <footer className="bc-footer">
        <div className="bc-footer-brand">
          <Image src={withBasePath('/branchcut-icon.svg')} alt="" width={88} height={48} />
          <strong>Branchcut</strong>
          <p>Find files and search their contents.</p>
        </div>
        <nav aria-label="Documentation">
          <strong>Learn</strong>
          <Link href="/docs/getting-started/installation">Installation</Link>
          <Link href="/docs/getting-started/quick-start">Quick start</Link>
          <Link href="/docs/reference/cli">CLI reference</Link>
          <Link href="/docs/reference/glob-syntax">Glob syntax</Link>
        </nav>
        <nav aria-label="Project">
          <strong>Project</strong>
          <a href={repositoryUrl}>Source on GitHub</a>
          <a href={`${repositoryUrl}/issues`}>Report an issue</a>
          <Link href="/docs/evidence/cli-comparison">Benchmarks</Link>
          <a href={`${repositoryUrl}/blob/master/LICENSE`}>MIT license</a>
        </nav>
        <p className="bc-footer-note">
          The core engine and minimal CLI use only the Rust standard library.
          The default CLI includes regex support.
        </p>
      </footer>

      <ScrollReveal />
    </main>
  );
}
