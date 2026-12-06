#!/usr/bin/env node
/**
 * Convert x-ready markdown → styled HTML for copy-paste into X's Article editor.
 *
 * Usage:
 *   node scripts/md-to-x-html.js outputs/articles/2026-04-18-thin-harness-tax-part-1-x-ready.md \
 *                                outputs/articles/2026-04-18-thin-harness-tax-part-2-x-ready.md
 *
 * Why this exists: X's Article editor does NOT interpret pasted markdown syntax
 * (`**bold**`, `## heading`). It pastes the literal characters. If you open the
 * generated .html file in Chrome, select-all, copy, then paste into X's Article
 * editor, the rich-text clipboard carries the styling — headings become
 * subheadings, **bold** becomes bold, etc.
 *
 * Known limitations:
 * - Tweet URLs on their own line are rendered as plaintext links. After pasting
 *   the HTML into X, you may need to delete each link and re-paste the URL alone
 *   on an empty line so X auto-embeds the tweet card. The placeholders below are
 *   highlighted in blue so they're easy to spot.
 * - Code blocks paste as monospace but may not land as X's "atomic" code-block
 *   entity. If fidelity matters, use the kimaki content_state JSON path.
 */

const fs = require('fs');
const path = require('path');

function convertMarkdown(md) {
  // Strip frontmatter
  md = md.replace(/^---[\s\S]*?---\n/, '');
  // Strip HTML comments (operator notes at top of x-ready files)
  md = md.replace(/<!--[\s\S]*?-->/g, '');

  // Extract fenced code blocks first to protect them from other transforms
  const codeBlocks = [];
  md = md.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push({ lang: lang || 'text', code });
    return `\u0000CODEBLOCK${idx}\u0000`;
  });

  // Extract inline code next
  const inlineCodes = [];
  md = md.replace(/`([^`\n]+)`/g, (_, code) => {
    const idx = inlineCodes.length;
    inlineCodes.push(code);
    return `\u0000INLINE${idx}\u0000`;
  });

  // Now split into blocks by blank lines
  const blocks = md.split(/\n{2,}/).map(b => b.trim()).filter(Boolean);

  const htmlBlocks = blocks.map(block => {
    // Tweet URL on its own line
    if (/^https:\/\/x\.com\/[^/]+\/status\/\d+\s*$/.test(block)) {
      const url = block.trim();
      return `<p class="tweet-embed"><a href="${url}">${url}</a></p>`;
    }

    // H2 heading
    if (block.startsWith('## ')) {
      return `<h2>${inlineTransform(escapeHtml(block.slice(3)))}</h2>`;
    }

    // Horizontal rule
    if (block === '---') {
      return '<hr/>';
    }

    // Unordered list
    if (block.split('\n').every(line => /^- /.test(line.trim()))) {
      const items = block.split('\n')
        .map(line => line.trim().slice(2))
        .map(item => `  <li>${inlineTransform(escapeHtml(item))}</li>`)
        .join('\n');
      return `<ul>\n${items}\n</ul>`;
    }

    // Regular paragraph — treat single newlines as line breaks
    const lines = block.split('\n').map(l => inlineTransform(escapeHtml(l))).join('<br/>\n');
    return `<p>${lines}</p>`;
  });

  let html = htmlBlocks.join('\n\n');

  // Restore inline codes
  html = html.replace(/\u0000INLINE(\d+)\u0000/g, (_, idx) =>
    `<code>${escapeHtml(inlineCodes[+idx])}</code>`);

  // Restore code blocks
  html = html.replace(/\u0000CODEBLOCK(\d+)\u0000/g, (_, idx) => {
    const { lang, code } = codeBlocks[+idx];
    return `<pre><code class="language-${lang}">${escapeHtml(code)}</code></pre>`;
  });

  return html;
}

function inlineTransform(text) {
  // Bold before italic (so ** doesn't get mistaken as two * *)
  text = text.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  // Italic
  text = text.replace(/(^|[\s(])\*([^*\n]+)\*([\s.,;:)!?]|$)/g, '$1<em>$2</em>$3');
  return text;
}

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function wrap(bodyHtml, title) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>
body {
  max-width: 720px;
  margin: 40px auto;
  padding: 20px;
  font: 17px/1.6 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  color: #0f1419;
  background: #fff;
}
.x-instructions {
  background: #fff9e6;
  border: 1px solid #f2c94c;
  border-radius: 6px;
  padding: 12px 16px;
  margin-bottom: 32px;
  font-size: 14px;
  color: #8a6d00;
}
.x-instructions code {
  background: #fff3b8;
  font-size: 13px;
}
.x-paste {
  /* This is what you select-all and copy. */
}
h2 { margin: 36px 0 12px; font-size: 22px; font-weight: 700; line-height: 1.3; }
p { margin: 16px 0; }
code {
  background: #f6f8fa;
  padding: 2px 6px;
  border-radius: 3px;
  font-family: ui-monospace, Menlo, Consolas, monospace;
  font-size: 14px;
}
pre {
  background: #f6f8fa;
  padding: 16px;
  border-radius: 6px;
  overflow-x: auto;
  margin: 20px 0;
}
pre code { background: transparent; padding: 0; font-size: 13px; }
strong { font-weight: 700; }
em { font-style: italic; }
ul { margin: 16px 0; padding-left: 28px; }
li { margin: 4px 0; }
hr { border: 0; border-top: 1px solid #e1e4e8; margin: 32px 0; }
.tweet-embed {
  background: #eef5ff;
  border: 1px dashed #8ab8ff;
  padding: 12px 16px;
  border-radius: 6px;
  font-family: ui-monospace, Menlo, monospace;
  font-size: 13px;
  margin: 20px 0;
}
.tweet-embed::before {
  content: "↓ Tweet embed — may need separate paste in X editor ";
  display: block;
  font-family: -apple-system, sans-serif;
  font-size: 12px;
  color: #5a86cc;
  margin-bottom: 6px;
  font-weight: 600;
}
.tweet-embed a { color: #1d9bf0; text-decoration: none; }
</style>
</head>
<body>

<div class="x-instructions">
<strong>To paste this into X's Article editor:</strong>
<ol>
  <li>Scroll to the <code>.x-paste</code> section below (starts after this box).</li>
  <li>Click anywhere in the content, press <code>Ctrl+A</code> (or <code>Cmd+A</code>) to select all.</li>
  <li>Press <code>Ctrl+C</code> (or <code>Cmd+C</code>) to copy.</li>
  <li>Paste into the X Article editor body. Headings, bold, paragraphs should carry over.</li>
  <li>For each <em>blue dashed box</em> (tweet embed): if X did not auto-embed the URL as a tweet card, delete the plain URL line in the editor and paste the URL again on its own empty line. X should then render it as an embedded tweet.</li>
</ol>
</div>

<div class="x-paste">
${bodyHtml}
</div>

</body>
</html>
`;
}

// Main
const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('Usage: node scripts/md-to-x-html.js <file1.md> [file2.md] ...');
  process.exit(1);
}

for (const f of files) {
  const md = fs.readFileSync(f, 'utf-8');
  const title = path.basename(f, '.md');
  const html = wrap(convertMarkdown(md), title);
  const out = f.replace(/\.md$/, '.html');
  fs.writeFileSync(out, html);
  console.log(`Wrote ${out}`);
}
