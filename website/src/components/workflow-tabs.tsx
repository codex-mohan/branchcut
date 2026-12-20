'use client';

import { Check, Copy } from 'lucide-react';
import Link from 'next/link';
import { useState, type KeyboardEvent } from 'react';
import { copyText } from '@/lib/clipboard';

type Workflow = {
  id: string;
  label: string;
  title: string;
  description: string;
  points: string[];
  command: string;
  path: string;
  branch: string;
  guide: string;
  output: {
    meta: [string, string];
    files?: Array<[string, string]>;
    raw?: string;
    stats: Array<[string, string]>;
  };
};

const workflows: Workflow[] = [
  {
    id: 'everyday',
    label: 'Everyday search',
    title: 'Find a filename without learning glob syntax.',
    description:
      'Plain text searches filename containment. Use explicit glob syntax only when structure and wildcards matter.',
    points: ['Literal filename search', 'ASCII smart case', 'Hidden paths excluded by default', 'Depth bounds'],
    command:
      "branchcut --cwd . config --exclude '**/target/**' --exclude '**/node_modules/**'",
    path: '~/workspace/branchcut',
    branch: 'git:main ✓',
    guide: '/docs/guides/simple-search',
    output: {
      meta: ['6 matches', '12.569 ms'],
      files: [
        ['MATCH', 'website/eslint.config.mjs'],
        ['MATCH', 'src/cli/config.rs'],
        ['MATCH', 'website/next.config.mjs'],
        ['MATCH', 'website/postcss.config.mjs'],
        ['MATCH', 'website/tsconfig.json'],
        ['MATCH', 'website/tsconfig.tsbuildinfo'],
      ],
      stats: [['directories opened', '239'], ['metadata calls', '1'], ['errors', '0']],
    },
  },
  {
    id: 'compose',
    label: 'Composed query',
    title: 'Compose the entire selection into one query.',
    description:
      'Globs, exclusions, metadata predicates, and limits are compiled together and evaluated from cheapest to most expensive.',
    points: ['Repeatable globs', 'Extension and type filters', 'Size and modification time', 'Limit without unnecessary metadata'],
    command:
      "branchcut --glob '**/*.{rs,toml}' --exclude '**/target/**' --limit 4 --stats",
    path: '~/workspace/branchcut',
    branch: 'git:main ✓',
    guide: '/docs/guides/query-planning',
    output: {
      meta: ['4 matches', '1.764 ms'],
      files: [
        ['FILE', 'Cargo.toml'],
        ['FILE', 'examples/measure_engine.rs'],
        ['FILE', 'src/cli/args.rs'],
        ['FILE', 'src/cli/config.rs'],
      ],
      stats: [['directories opened', '17'], ['entries inspected', '133'], ['metadata calls', '1']],
    },
  },
  {
    id: 'content',
    label: 'Content search',
    title: 'Search the files your query selects.',
    description:
      'Select log files and match an error pattern. Path filters run before Branchcut reads file contents.',
    points: ['Literal and line-oriented regex matching', 'Context, word boundaries, and case controls', 'Search files or stdin', 'Text, JSON Lines, CSV, and TSV output'],
    command: "branchcut grep -i -E 'error [0-9]+' logs/ --glob '**/*.log'",
    path: '~/workspace/branchcut',
    branch: 'git:main ·',
    guide: '/docs/guides/content-search',
    output: {
      meta: ['2 matching lines', 'Example output'],
      raw: 'logs/server.log:3:1:ERROR 503 upstream unavailable\nlogs/server.log:8:1:ERROR 504 upstream timeout',
      stats: [['file filter', '**/*.log'], ['matcher', 'regex'], ['case', 'insensitive']],
    },
  },
  {
    id: 'automation',
    label: 'Automation',
    title: 'Keep exact native paths between programs.',
    description:
      'Choose line-oriented, JSON Lines, or NUL-delimited output. Command execution receives native paths as separate arguments.',
    points: ['NUL-delimited paths', 'JSON Lines with native companions', 'Shell-free command templates', 'Per-match or bounded batches'],
    command: "branchcut --glob '**/*.rs' --json --limit 3",
    path: '~/workspace/branchcut',
    branch: 'git:main ✓',
    guide: '/docs/guides/output-and-exec',
    output: {
      meta: ['3 streamed rows', 'JSON Lines'],
      raw: '{"path":"examples/measure_engine.rs"}\n{"path":"src/cli/args.rs"}\n{"path":"src/cli/config.rs"}',
      stats: [['shell interpolation', 'none'], ['native paths', 'preserved'], ['errors', '0']],
    },
  },
  {
    id: 'library',
    label: 'Rust library',
    title: 'Compile once, then stream native paths from Rust.',
    description:
      'The CLI is a thin adapter over the reusable library. Build a typed query, compile it, and visit paths with cancellation and error handling.',
    points: ['Typed query API', 'Reusable compiled plans', 'Sequential and parallel visitors', 'Candidate explanations'],
    command: `use branchcut::Query;
use std::ops::ControlFlow;
use std::path::Path;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let plan = Query::glob("src/**/*.rs").compile()?;
    plan.visit(&mut |path: &Path| {
        println!("{}", path.display());
        Ok(ControlFlow::Continue(()))
    })?;
    Ok(())
}`,
    path: '~/workspace/branchcut',
    branch: 'git:main ✓',
    guide: '/docs/tutorials/rust-library',
    output: {
      meta: ['Native paths', 'Example output'],
      raw: 'src/cli/args.rs\nsrc/cli/config.rs\nsrc/lib.rs',
      stats: [['query', 'compiled once'], ['results', 'streamed']],
    },
  },
];

export function WorkflowTabs() {
  const [selectedId, setSelectedId] = useState<Workflow['id']>('everyday');
  const [copied, setCopied] = useState(false);
  const selected = workflows.find((item) => item.id === selectedId) ?? workflows[0];

  function selectWorkflow(id: Workflow['id']) {
    setSelectedId(id);
    setCopied(false);
  }

  function navigateTabs(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const count = workflows.length;
    const destinations: Partial<Record<string, number>> = {
      ArrowLeft: (index + count - 1) % count,
      ArrowRight: (index + 1) % count,
      Home: 0,
      End: count - 1,
    };
    const nextIndex = destinations[event.key];
    if (nextIndex === undefined) return;
    event.preventDefault();
    const next = workflows[nextIndex];
    selectWorkflow(next.id);
    document.getElementById(`workflow-tab-${next.id}`)?.focus();
  }

  async function copyCommand() {
    if (!(await copyText(selected.command))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  }

  return (
    <div className="bc-feature-showcase" data-reveal="up">
      <header className="bc-feature-heading" data-reveal="left">
        <h2>See Branchcut in use</h2>
        <p>
          Pick a workflow to see a command or code example and its output.
        </p>
      </header>

      <div className="bc-feature-tabs" role="tablist" aria-label="Branchcut workflow">
        {workflows.map((workflow, index) => (
          <button
            type="button"
            role="tab"
            id={`workflow-tab-${workflow.id}`}
            aria-selected={workflow.id === selected.id}
            aria-controls="workflow-panel"
            tabIndex={workflow.id === selected.id ? 0 : -1}
            className={workflow.id === selected.id ? 'active' : ''}
            key={workflow.id}
            onClick={() => selectWorkflow(workflow.id)}
            onKeyDown={(event) => navigateTabs(event, index)}
          >
            {workflow.label}
          </button>
        ))}
      </div>

      <div className="bc-feature-panel" id="workflow-panel" role="tabpanel" aria-labelledby={`workflow-tab-${selected.id}`} key={selected.id}>
        <div className="bc-feature-copy">
          <h3>{selected.title}</h3>
          <p>{selected.description}</p>
          <div className="bc-feature-points">
            {selected.points.map((point) => <span key={point}>{point}</span>)}
          </div>
          <div className="bc-feature-links">
            <Link href={selected.guide}>Read the guide</Link>
            <Link href="/docs/reference/feature-status">Feature status</Link>
          </div>
        </div>

        <div className="bc-console-stage">
          <div className="bc-console-window">
            <div className="bc-console-bar">
              <span className="bc-window-controls" aria-hidden="true"><i /><i /><i /></span>
              <span>Branchcut · example session</span>
              <button type="button" onClick={copyCommand} aria-label={copied ? 'Copied' : 'Copy example'}>
                {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              </button>
            </div>

            <div className="bc-console-screen" aria-live="polite">
              <div className="bc-shell-prompt" aria-label="Shell prompt">
                <span className="user">mohan</span>
                <span className="host">branchcut</span>
                <span className="path">{selected.path}</span>
                <span className="branch">{selected.branch}</span>
              </div>
              <div className="bc-command-line">
                <span aria-hidden="true">❯</span>
                <code>{selected.command}</code>
                <i aria-hidden="true" />
              </div>
              <div className="bc-console-output">
                <div className="bc-output-meta">
                  <b>{selected.output.meta[0]}</b>
                  <span>{selected.output.meta[1]}</span>
                </div>
                {selected.output.files?.map(([kind, value]) => (
                  <div className="bc-output-line" key={`${kind}-${value}`}>
                    <span>{kind}</span>
                    <code>{value}</code>
                    <b>✓</b>
                  </div>
                ))}
                {selected.output.raw && (
                  <pre className="bc-output-raw"><code>{selected.output.raw}</code></pre>
                )}
                <div className="bc-output-stats">
                  {selected.output.stats.map(([label, value]) => (
                    <span key={label}>{label} <b>{value}</b></span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}
