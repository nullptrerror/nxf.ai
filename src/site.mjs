// Facts that several pages use. `npm run test:published` compares them with their sources.
export const ORIGIN = 'https://nxf.ai';
export const VERSION = '0.3.1';
export const PAVE = 'https://pave.nxf.ai';
export const REPO = 'https://github.com/nullptrerror/pave-core';
export const DOCS = `${REPO}/blob/main/docs`;
export const SOURCE = 'https://github.com/nullptrerror/nxf.ai';
export const REPORT = `${REPO}/issues/new?template=1-pdf.yml`;

/** From docs/accuracy.md of pave-core. */
export const ACCURACY = {
  rules: { wrong: 240, noticed: 239, right: 195, accepted: 181 },
  techniques: { wrong: 39, noticed: 28, right: 42, accepted: 42 },
};

/** From the README of @nxf/pave-core. */
export const SPEED = [['12 pages', '0.1 MB', '0.1 s', '19 MB'], ['756 pages', '21 MB', '4.4 s', '636 MB'], ['5,364 short pages', '24 MB', '3.9 s', '713 MB']];

export const GUIDES = [
  { path: '/guides/github-actions', name: 'GitHub Actions', title: 'Check PDF accessibility in GitHub Actions', text: 'Fail a pull request when a PDF breaks PDF/UA or WCAG.' },
  { path: '/guides/python', name: 'Python and command line', title: 'Check PDF accessibility with Python or the command line', text: 'One command without an installation, and a script that reads the report.' },
  { path: '/guides/javascript', name: 'JavaScript and Node.js', title: 'Check PDF accessibility in JavaScript and Node.js', text: 'Scan files in the browser without an upload, or on a server.' },
  { path: '/guides/rust', name: 'Rust', title: 'Check PDF accessibility in Rust', text: 'A crate that takes bytes and returns a report.' },
];

export const PROJECTS = [
  { name: 'Fieldnotes', repo: 'oscp', text: 'An offline checklist and command notebook for the OSCP+ exam, for Kali Linux.' },
  { name: 'DotNetE2EStarterKit', repo: 'DotNetE2EStarterKit', text: 'A starting point for browser tests in .NET, with Playwright, NUnit, Allure reports and GitHub Actions.' },
  { name: 'ImagePdfReaderConsole', repo: 'ImagePdfReaderConsole', text: 'Turns scanned PDFs into text files on Windows, many pages at a time, with Tesseract.' },
  { name: 'Playwright.Benchmarks', repo: 'Playwright.Benchmarks', text: 'Measures how long different Playwright methods take in .NET.' },
];

/** What the search dialog finds: [title, other words, kind, target]. */
export const ENTRIES = [
  ['Home', 'start nxf nullptrerror', 'go', '/'],
  ['Open the PDF checker', 'pave browser try scan upload file', 'go', PAVE],
  ...GUIDES.map(({ name, title, path }) => [`Guide: ${name}`, title, 'go', path]),
  ['How accurate is PAVE?', 'accuracy tests results errors', 'go', '/#accuracy'],
  ['How fast is PAVE?', 'speed time memory benchmark performance', 'go', '/#speed'],
  ['Command: check one file', 'uvx pip run cli', 'copy', 'uvx --from pave-cli pave document.pdf --text'],
  ['Command: install for JavaScript', 'npm add package node', 'copy', 'npm install @nxf/pave-core'],
  ['Command: install for Rust', 'cargo add crate', 'copy', 'cargo add pave-core'],
  ['Command: install for Python', 'pip pypi', 'copy', 'pip install pave-cli'],
  ['Findings and how to fix them', 'errors problems help', 'go', `${DOCS}/findings.md`],
  ['ADA, Section 508 and EU rules', 'laws standards wcag en 301 549', 'go', `${DOCS}/laws.md`],
  ['Report a PDF with a wrong result', 'bug issue problem contact', 'go', REPORT],
  ['PAVE on GitHub', 'source code repository star', 'go', REPO],
  ['Other projects', 'fieldnotes oscp playwright dotnet ocr', 'go', '/#projects'],
  ['Light or dark colors', 'theme mode night', 'do', 'theme'],
];
