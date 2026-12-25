import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";

let passed = 0;
let failed = 0;

function assert(condition: unknown, message: string): void {
  if (condition) {
    passed += 1;
    console.log(`PASS ${message}`);
    return;
  }
  failed += 1;
  console.error(`FAIL ${message}`);
}

async function read(path: string): Promise<string> {
  return readFile(new URL(path, import.meta.url), "utf8");
}

async function main(): Promise<void> {
  const home = await read("../dashboard/index.html");
  const about = await read("../dashboard/about.html");
  const litepaper = await read("../dashboard/litepaper.html");
  const organizations = await read("../dashboard/organizations.html");
  const buy = await read("../dashboard/buy.html");
  const terminal = await read("../dashboard/terminal.html");
  const faq = await read("../dashboard/faq.html");
  const mining = await read("../dashboard/mining.html");
  const relaunch = await read("../dashboard/relaunch.html");
  const notFound = await read("../dashboard/404.html");
  const tsconfig = await read("../tsconfig.json");
  const css = await read("../dashboard/style.css");
  const pages = [home, about, litepaper, organizations, buy, terminal, faq, mining, relaunch, notFound];

  assert(home.includes("You belong here."), "homepage explains participation without requiring ESTR");
  assert(home.includes("DOES NOT"), "homepage states what ESTR does not represent");
  assert(
    home.includes("A later goal is responsible partnerships") &&
      litepaper.includes("A later goal is responsible partnerships") &&
      !home.includes("Exploration of responsible partnerships") &&
      !litepaper.includes("Exploration of responsible partnerships") &&
      !home.includes("Responsible partnerships, fundraising exploration"),
    "solidarity pillars describe partnership exploration rather than current partnerships",
  );
  assert(home.includes("/organizations.html"), "homepage links to the organizations page");
  assert(
    home.includes("See how community organizations may fit the mission") &&
      !home.includes("See how supported organizations may fit the mission"),
    "homepage does not describe organizations as already supported",
  );

  assert(!home.includes("mint authority remains active"), "homepage does not claim mint authority is active");
  assert(!home.includes("/content.ts"), "homepage does not call unpublished CMS content");
  assert(pages.every((page) => !page.includes("/content.ts")), "public pages do not call unpublished CMS content");
  assert(home.includes('href="#main"'), "homepage has a skip link");
  assert(terminal.includes('href="/style.css"'), "terminal loads stylesheet before scripts");
  assert(terminal.includes('href="#main"'), "terminal has a skip link");

  assert(about.includes("The mint authority is disabled"), "about page states mint authority is disabled");
  assert(about.includes("Token metadata is immutable"), "about page states metadata is immutable");
  assert(!about.includes("mint authority remains"), "about page no longer says mint authority remains active");
  assert(!about.includes("Token metadata is mutable"), "about page no longer says metadata is mutable");

  assert(litepaper.includes("The mint authority is disabled"), "litepaper states mint authority is disabled");
  assert(litepaper.includes("Token metadata is immutable"), "litepaper states metadata is immutable");
  assert(!litepaper.includes("mint authority remains active"), "litepaper no longer says mint authority remains active");
  assert(!litepaper.includes("Token metadata remains mutable"), "litepaper no longer says metadata remains mutable");

  assert(
    organizations.includes("No partnership, endorsement, or"),
    "organizations page does not invent partnerships",
  );
  assert(
    organizations.includes("Applications are closed") ||
      organizations.includes("Submissions are closed"),
    "organizations page says applications are closed",
  );
  assert(
    organizations.includes("No completed grants claimed"),
    "organizations page does not claim completed funding",
  );

  assert(buy.includes("Checkout is not enabled") || buy.includes("Checkout is not enabled, and participation"), "buy page says checkout is not enabled");
  assert(buy.includes("does not place trades"), "buy page says it does not place trades");
  assert(buy.includes("enough liquidity"), "buy page explains when the quote stays unavailable");
  assert(buy.includes("og:title"), "buy page has Open Graph metadata");
  assert(home.includes("og:image") && home.includes("twitter:card"), "homepage has social preview metadata");
  assert(pages.every((page) => page.includes("og:image") && page.includes("/favicon.svg") && page.includes("fonts.googleapis.com")), "public pages have social preview, favicon, and font preconnect");
  assert(buy.includes('id="order-status"') && buy.includes("Checkout is not enabled."), "buy page initial order status says checkout is not enabled");
  assert(buy.includes("01 / MARKET QUOTE") && !buy.includes("YOUR PURCHASE"), "buy page describes a quote instead of a purchase");
  assert(terminal.includes("PUBLIC TOKEN RECORD") && !terminal.includes("ASSET MANAGEMENT"), "terminal heading area describes a public token record");
  assert(!about.includes("guaranteed transgender") && !litepaper.includes("guaranteed transgender"), "public copy does not guarantee transgender representation");
  assert(!tsconfig.includes('"types"'), "tsconfig does not require a types library that Vercel function compile cannot see");
  assert(buy.includes("/organizations.html"), "buy page links to organizations");
  assert(buy.includes("/terminal.html"), "buy page links to the terminal");
  assert(terminal.includes("Live token record."), "terminal heading describes the live token record");
  assert(terminal.includes("/organizations.html") && terminal.includes("/buy.html"), "terminal links to the other public pages");
  assert(litepaper.includes("/organizations.html") && litepaper.includes("/about.html"), "litepaper links to the other public pages");
  assert(about.includes("/buy.html") && organizations.includes("/buy.html"), "about and organizations link to the quote page");
  assert(
    about.includes("<strong>Estrogen United</strong>") &&
      litepaper.includes("<strong>Estrogen United</strong>") &&
      !about.includes("<strong>Estrogen</strong>") &&
      !litepaper.includes("<strong>Estrogen</strong>") &&
      !terminal.includes("<strong>Estrogen</strong>"),
    "public token pages use the on-chain name Estrogen United",
  );
  assert(terminal.includes('id="token-name"') && terminal.includes('id="market-quote"'), "terminal shows live name and market quote");
  assert(terminal.includes("does not publish a holder count") && terminal.includes("View mint on Solana Explorer"), "terminal does not invent a holder list");
  assert(!buy.includes('max="1"'), "buy quantity is not capped at 1 before inventory loads");
  assert(
    terminal.indexOf("Transaction history") < terminal.indexOf("READ-ONLY MODE · NO TRANSACTIONS ENABLED") &&
      terminal.indexOf("Holder information") < terminal.indexOf("READ-ONLY MODE · NO TRANSACTIONS ENABLED"),
    "terminal footer comes after holder and transaction sections",
  );
  assert(
    pages.every((page) => page.includes('class="nav-toggle"') && page.includes('id="site-nav"') && page.includes("/nav.ts")),
    "public pages include the mobile menu button, site nav, and nav script",
  );
  assert(css.includes("min-height: 44px"), "mobile navigation controls keep a 44px tap target");
  assert(css.includes("select:focus-visible"), "select controls keep a visible keyboard focus style");

  const buyScript = await read("../dashboard/buy.ts");
  assert(
    buyScript.includes("Phantom wallet not detected. Checkout is not enabled.") &&
      !buyScript.includes("Install Phantom to continue."),
    "quote wallet errors do not imply that checkout can continue",
  );

  const navScript = await read("../dashboard/nav.ts");
  assert(
    navScript.includes('classList.add("js")') &&
      css.includes("html.js .site-nav") &&
      css.includes("html.js .nav-toggle"),
    "mobile navigation stays available when JavaScript does not run",
  );

  assert(home.includes("/faq.html") && home.includes("/mining.html") && home.includes("/relaunch.html"), "homepage links FAQ, mining, and relaunch preparation");
  assert(
    !existsSync(new URL("../dashboard/public/Neon ESTR Estrogen United Token.png", import.meta.url)),
    "unused token image is not published from the public folder",
  );
  assert(
    /<nav id="site-nav"[^>]*>[\s\S]*<a href="\/"[^>]*>HOME<\/a>/.test(home) &&
      home.includes('href="#mission"') &&
      home.includes('href="#participate"'),
    "homepage navigation includes HOME and keeps the in-page mission links",
  );
  assert(!home.includes("/content.ts"), "homepage still does not call unpublished CMS content");
  assert(pages.every((page) => !page.includes("/content.ts")), "public pages still do not call unpublished CMS content");
  assert(faq.includes("No coordinated relaunch has been approved or published"), "FAQ says the relaunch has not been published");
  assert(faq.includes("mining cannot secure Solana"), "FAQ says mining cannot secure Solana");
  assert(mining.includes("Mining does not secure Solana") && mining.includes("No live mining dashboard"), "mining page distinguishes research from a live network");
  assert(!mining.includes("hash rate") && !mining.includes("Hash rate") || mining.includes("does not invent network hash rate"), "mining page does not invent hash-rate figures");
  assert(relaunch.includes("This page does not announce that a relaunch"), "relaunch page does not claim a published relaunch");
  assert(relaunch.includes("The official website is https://estrogen-united.vercel.app"), "relaunch page publishes the official website address");
  assert(
    relaunch.includes("A complete token distribution table is not published") &&
      relaunch.includes("does not invent a holder ranking") &&
      relaunch.includes("A Raydium pool exists for this mint") &&
      relaunch.includes("does not publish a live liquidity figure"),
    "relaunch page describes distribution and liquidity without inventing figures",
  );
  assert(
    buy.includes("The official website is https://estrogen-united.vercel.app") &&
      buy.includes("Do not send wallet secrets to anyone claiming to represent this project."),
    "quote page publishes the official website address",
  );
  assert(
    terminal.includes("The official website is https://estrogen-united.vercel.app") &&
      terminal.includes("Do not send wallet secrets to anyone claiming to represent this project."),
    "terminal publishes the official website address",
  );
  assert(
    home.includes("The official website is https://estrogen-united.vercel.app") &&
      about.includes("The official website is https://estrogen-united.vercel.app") &&
      mining.includes("The official website is https://estrogen-united.vercel.app") &&
      organizations.includes("The official website is https://estrogen-united.vercel.app") &&
      litepaper.includes("The official website is https://estrogen-united.vercel.app") &&
      notFound.includes("The official website is https://estrogen-united.vercel.app"),
    "remaining public pages publish the official website address",
  );
  assert(relaunch.includes("Estrogen United") && relaunch.includes("FxtNfwjqEspDV57cret5fuSxd2evv1cvSWJ1G3RDHSH4"), "relaunch page uses the on-chain name and mint");
  assert(!pages.some((page) => page.includes("guaranteed returns") || page.includes("exchange listing is live")), "public pages do not promise returns or live listings");
  assert(about.includes("FxtNfwjqEspDV57cret5fuSxd2evv1cvSWJ1G3RDHSH4"), "about page publishes the mint address");
  assert(buy.includes("Estrogen United · ESTR"), "buy page uses the on-chain token name");
  assert(buy.includes("public ESTR inventory record"), "buy page describes a public inventory record instead of checkout stock");
  assert(buy.includes('aria-describedby="inventory-status"'), "buy quantity is described by the inventory status");
  assert(buy.includes("<noscript>") && buy.includes("needs JavaScript to load the public inventory record"), "buy page explains the JavaScript requirement");
  assert(buy.includes("Connecting a wallet does not enable checkout or request a transaction."), "buy page says wallet connection does not enable checkout");
  assert(terminal.includes("<noscript>") && terminal.includes("Live token data needs JavaScript"), "terminal explains the JavaScript requirement");
  assert(
    terminal.includes('type="button" data-copy="FxtNfwjqEspDV57cret5fuSxd2evv1cvSWJ1G3RDHSH4"') &&
      terminal.includes('aria-label="Copy mint address"'),
    "terminal copy buttons are typed and labeled",
  );
  assert(
    buy.includes('id="order-status" role="status"') &&
      terminal.includes('id="market-quote" role="status"'),
    "quote and terminal loading states are announced as status text",
  );
  assert(notFound.includes("PAGE NOT FOUND") && notFound.includes("RETURN HOME"), "missing pages have a branded not-found screen");
  assert(
    notFound.includes('href="/terminal.html"') && notFound.includes("VIEW THE TERMINAL"),
    "not-found page links the public terminal",
  );
  assert(notFound.includes('content="noindex"'), "not-found page is marked noindex");
  assert(!notFound.includes("/content.ts"), "not-found page does not call unpublished CMS content");
  assert(buy.includes('alt="Estrogen United"') && terminal.includes('alt="Estrogen United"'), "quote and terminal logos use the project name");
  assert(buy.includes("/relaunch.html") && terminal.includes("/relaunch.html"), "quote and terminal link to relaunch preparation");
  assert(pages.every((page) => page.includes('href="/relaunch.html"')), "public pages link to relaunch preparation");
  assert(buy.includes('footer-nav') && buy.includes("/relaunch.html"), "quote footer links to relaunch preparation");
  assert(terminal.includes('footer-nav') && terminal.includes("/relaunch.html"), "terminal footer links to relaunch preparation");
  assert(relaunch.includes("on-chain metadata name is Estrogen United"), "relaunch page states the on-chain metadata name");
  assert(
    terminal.includes("A later goal is to explore responsible ways to support existing community organizations.") &&
      !terminal.includes(">Explore responsible ways to support existing community organizations."),
    "terminal does not imply current partnerships",
  );
  assert(
    terminal.includes("exploring responsible ways") &&
      terminal.includes("to support existing organizations") &&
      !terminal.includes("bringing people together, supporting existing"),
    "terminal introduction does not claim current organization support",
  );
  assert(terminal.includes("PROJECT WALLET") && !terminal.includes(">OWNER<"), "terminal wallet panel is labeled as the project wallet");
  assert(
    faq.indexOf("What is Estrogen United?") < faq.indexOf("Do I need ESTR to participate?") &&
      faq.indexOf("Do I need ESTR to participate?") < faq.indexOf("Has a token relaunch happened?") &&
      faq.indexOf("Has a token relaunch happened?") < faq.indexOf("Is ESTR mineable?") &&
      faq.indexOf("Is ESTR mineable?") < faq.indexOf("Can I buy ESTR on this website?") &&
      faq.indexOf("Can I buy ESTR on this website?") < faq.indexOf("What is the token name and ticker?") &&
      faq.indexOf("What is the token name and ticker?") < faq.indexOf("What is the current supply?") &&
      faq.indexOf("What is the current supply?") < faq.indexOf("Are mint and freeze authorities disabled?") &&
      faq.indexOf("Are mint and freeze authorities disabled?") < faq.indexOf("Why is the market quote sometimes unavailable?") &&
      faq.indexOf("Why is the market quote sometimes unavailable?") < faq.indexOf("Are organization applications open?") &&
      faq.indexOf("Are organization applications open?") < faq.indexOf("Does holding ESTR grant governance rights?") &&
      faq.indexOf("Does holding ESTR grant governance rights?") < faq.indexOf("How do I know this is the official website?"),
    "FAQ questions appear in a readable order",
  );
  assert(
    faq.includes("The official website is https://estrogen-united.vercel.app") &&
      faq.includes("Do not send wallet secrets to anyone claiming to represent this project."),
    "FAQ explains how to recognize the official website",
  );
  assert(faq.includes("Questions about the project today"), "FAQ has a section heading for the question list");
  assert(
    litepaper.includes("<strong>Disabled</strong>") && litepaper.includes("<strong>Immutable</strong>"),
    "litepaper lists disabled authorities and immutable metadata",
  );
  assert(
    relaunch.includes("/mining.html") && relaunch.includes("/terminal.html") && relaunch.includes("/buy.html"),
    "relaunch page links mining, terminal, and quote pages",
  );
  assert(
    [home, about, organizations, faq, mining, relaunch, notFound].every((page) =>
      page.includes('href="/faq.html"') && page.includes('href="/relaunch.html"')
    ),
    "community pages keep FAQ and relaunch preparation in the footer or navigation",
  );
  assert(
    /<footer[\s\S]*<a href="\/terminal\.html"[^>]*>ESTR TERMINAL<\/a>/.test(organizations) &&
      /<footer[\s\S]*<a href="\/terminal\.html"[^>]*>ESTR TERMINAL<\/a>/.test(notFound),
    "organizations and not-found pages keep the public terminal in the footer",
  );

  assert(
    /<footer[\s\S]*<a href="\/terminal\.html"[^>]*>ESTR TERMINAL<\/a>/.test(home) &&
      /<footer[\s\S]*<a href="\/terminal\.html"[^>]*>ESTR TERMINAL<\/a>/.test(buy) &&
      /<footer[\s\S]*<a href="\/terminal\.html"[^>]*>ESTR TERMINAL<\/a>/.test(litepaper),
    "homepage, quote, and litepaper keep the public terminal in the footer",
  );

  assert(
    home.includes("hoping to build relationships") &&
      !home.includes("foundations: building relationships") &&
      terminal.includes("hoping to create opportunities for meaningful community impact") &&
      !terminal.includes("and creating opportunities for meaningful community impact."),
    "homepage and terminal describe relationship and impact work as hoped-for rather than completed",
  );

  assert(
    home.includes("A later goal is source-backed information") &&
      litepaper.includes("A later goal is source-backed information") &&
      terminal.includes("A later goal is to document developments") &&
      !home.includes(">Source-backed information about legislation") &&
      !litepaper.includes(">Source-backed information about legislation"),
    "visibility pillars describe a later goal rather than a current reporting service",
  );

  assert(
    terminal.includes("A later goal is to create opportunities for people to contribute") &&
      !terminal.includes(">Create opportunities for people to contribute, participate, and help guide the project.<"),
    "terminal participation pillar describes a later goal rather than a current program",
  );
  assert(buy.includes("<span>Mint</span><strong>FxtNfwjqEspDV57cret5fuSxd2evv1cvSWJ1G3RDHSH4</strong>"), "quote page publishes the mint address");
  assert(mining.includes("test blocks of a unit that is not ESTR"), "mining page says prototype blocks are not live ESTR");
  assert(
    pages.every((page) => /<footer[\s\S]*<a href="https:\/\/estrogen-united\.vercel\.app">WEBSITE<\/a>/.test(page)),
    "public pages keep the official website in the footer",
  );
  assert(
    /<footer[\s\S]*<a href="\/about\.html">ABOUT<\/a>/.test(litepaper),
    "litepaper footer links to the about page",
  );
  assert(css.includes(".faq-list summary") && css.includes("min-height: 44px"), "FAQ questions keep a 44px tap target");
  assert(
    css.includes('.faq-list summary::after {\n  content: "+";') &&
      css.includes('.faq-list details[open] summary::after {\n  content: "–";'),
    "FAQ open and closed questions keep a visible marker",
  );
  assert(css.includes(".footer-nav a") && css.includes("min-height: 44px"), "footer links keep a 44px tap target");
  assert(css.includes(".copy-button") && css.includes("min-height: 44px") && css.includes("min-width: 44px"), "terminal copy buttons keep a 44px tap target");
  assert(
    css.includes(".home-nav nav a") &&
      css.includes(".topbar nav.site-nav a") &&
      css.includes(".paper-links a") &&
      css.includes("min-height: 44px"),
    "desktop navigation links keep a 44px tap target",
  );
  assert(
    css.includes(".home-secondary") && css.includes(".skip-link") && css.includes(".paper-back") && css.includes("min-height: 44px"),
    "secondary links, skip links, and the litepaper back link keep a 44px tap target",
  );
  assert(
    css.includes(".brand {") && css.includes(".home-brand {") && css.includes("min-height: 44px"),
    "brand links keep a 44px tap target",
  );
  assert(
    css.includes(".explorer-link") &&
      css.includes(".hero-bottom a") &&
      css.includes(".history-footer a") &&
      css.includes("noscript a") &&
      css.includes("min-height: 44px"),
    "terminal explorer and noscript links keep a 44px tap target",
  );
  assert(css.includes(".history-footer {") && css.includes("justify-content: space-between"), "terminal history footers keep a readable layout");
  assert(
    css.includes(".metric-note { letter-spacing: 0; font-size: 12px; line-height: 1.6; }"),
    "quote and terminal notes keep a readable text size",
  );
  assert(
    css.includes(".metric-note a") && css.includes("min-height: 44px"),
    "quote and terminal note links keep a 44px tap target",
  );
  assert(
    css.includes("#last-updated { color: var(--muted); width: 100%; text-align: right; font-size: 12px; }"),
    "terminal last-updated status keeps a readable text size",
  );
  assert(
    css.includes(".home-nav nav a,\n.topbar nav.site-nav a {") &&
      css.includes("font-size: 12px;\n  letter-spacing: 1px;\n}\n\n.home-nav nav a:hover"),
    "desktop navigation links keep a readable text size",
  );
  assert(
    css.includes(".home-nav nav a[aria-current=\"page\"],\n.topbar nav.site-nav a[aria-current=\"page\"],\n.paper-links a[aria-current=\"page\"],\n.site-nav a[aria-current=\"page\"] {") &&
      css.includes("text-decoration: underline;\n  text-underline-offset: 4px;") &&
      pages.filter((page) => page !== notFound).every((page) => page.includes('aria-current="page"')),
    "current navigation page is marked with more than color",
  );
  assert(
    css.includes(".footer-nav a {") &&
      css.includes("color: #d4baff;\n  font-family: \"DM Mono\", monospace;\n  font-size: 12px;"),
    "footer links keep a readable text size",
  );
  assert(
    css.includes(".home-primary,\n.home-secondary {") &&
      css.includes("font-size: 12px;\n  letter-spacing: 1px;\n}\n\n.home-primary {"),
    "primary and secondary buttons keep a readable text size",
  );
  assert(
    css.includes(".copy-address code {") &&
      css.includes("color: #d9c5f5;\n  font-size: 12px;"),
    "copyable mint and wallet addresses keep a readable text size",
  );
  assert(
    css.includes('.metric-label, .metric-note, .wallet-address span { display: block; color: var(--muted); font: 12px "DM Mono", monospace; letter-spacing: 1px; }'),
    "quote and terminal labels keep a readable text size",
  );
  assert(
    css.includes(".home-footer p,\n.home-footer > span {") &&
      css.includes("color: #c4b8d4;\n  font-family: \"DM Mono\", monospace;\n  font-size: 12px;"),
    "homepage footer text keeps a readable text size",
  );
  assert(
    css.includes(".copy-button {") &&
      css.includes("color: #c9a9f4;\n  font: 12px \"DM Mono\", monospace;"),
    "terminal copy buttons keep a readable text size",
  );
  assert(
    css.includes('.panel-tag { font: 12px "DM Mono", monospace; color: var(--purple); letter-spacing: 1px; }'),
    "terminal panel tags keep a readable text size",
  );
  assert(
    css.includes("color: #b3a8c2;\n  font: 12px \"DM Mono\", monospace;\n  letter-spacing: 1px;"),
    "quote and terminal footer text keeps a readable text size",
  );
  assert(
    css.includes(".paper-links a {") &&
      css.includes("color: #c7bfd3;\n  font-family: \"DM Mono\", monospace;\n  font-size: 12px;"),
    "litepaper navigation links keep a readable text size",
  );
  assert(
    css.includes('.wallet-address code { display: block; margin-top: 9px; color: #d7c5ef; font: 12px "DM Mono", monospace; overflow-wrap: anywhere; }'),
    "terminal wallet addresses keep a readable text size",
  );
  assert(
    css.includes(".home-explore-card > span {") &&
      css.includes("color: #b99aff;\n  font-family: \"DM Mono\", monospace;\n  font-size: 12px;"),
    "explore card labels keep a readable text size",
  );
  assert(
    css.includes(".topbar a {") &&
      css.includes("color: #c7bfd3;\n  font-family: \"DM Mono\", monospace;\n  font-size: 12px;\n  letter-spacing: 1px;"),
    "quote and terminal topbar links keep a readable text size",
  );
  assert(
    css.includes(".mission-origin {") &&
      css.includes("color: var(--purple);\n  font: 12px \"DM Mono\", monospace;\n  letter-spacing: 1.3px;"),
    "terminal mission origin label keeps a readable text size",
  );
  assert(
    css.includes(".pillar-number {") &&
      css.includes("color: var(--purple);\n  font: 12px \"DM Mono\", monospace;\n  letter-spacing: 1px;"),
    "terminal pillar numbers keep a readable text size",
  );
  assert(
    css.includes(".paper-footer small {\n  font-size: 12px;\n}"),
    "litepaper footer note keeps a readable text size",
  );
  assert(
    css.includes(".home-hero-mark small {") &&
      css.includes("color: #a99eb9;\n  font-family: \"DM Mono\", monospace;\n  font-size: 12px;\n  letter-spacing: 3px;"),
    "hero mark labels keep a readable text size",
  );
  assert(
    css.includes(".network-status, .refresh-info {") &&
      css.includes("color: #d4c9df;\n  font: 12px \"DM Mono\", monospace;\n  letter-spacing: 1px;"),
    "terminal network status keeps a readable text size",
  );
  assert(
    css.includes('.eyebrow { color: var(--purple); font: 12px "DM Mono", monospace; letter-spacing: 1.8px; margin: 0 0 12px; }'),
    "section eyebrows keep a readable text size",
  );
  assert(
    css.includes(".home-hero .eyebrow,") &&
      css.includes("color: #b99aff;\n  font-family: \"DM Mono\", monospace;\n  font-size: 12px;\n  letter-spacing: 2px;"),
    "homepage section eyebrows keep a readable text size",
  );
  assert(
    css.includes(".paper-version,\n.paper-section .eyebrow,\n.paper-card > span,\n.paper-roadmap article > span {\n  color: #b99aff;\n  font-family: \"DM Mono\", monospace;\n  font-size: 12px;\n  letter-spacing: 2px;\n}"),
    "litepaper labels keep a readable text size",
  );
  assert(
    css.includes(".paper-footer p,\n.paper-footer small {\n  display: block;\n  color: #a99eb9;\n  font-family: \"DM Mono\", monospace;\n  font-size: 12px;\n  letter-spacing: 2px;\n}"),
    "litepaper footer text keeps a readable text size",
  );
  assert(
    css.includes(".nav-toggle {") &&
      css.includes("color: #d4baff;\n  font: 700 12px \"DM Mono\", monospace;\n  letter-spacing: 1px;"),
    "mobile menu button keeps a readable text size",
  );
  assert(
    css.includes(".paper-nav-link {\n  color: #c3a1ff;\n  text-decoration: none;\n  font-family: \"DM Mono\", monospace;\n  font-size: 12px;\n  letter-spacing: 1px;"),
    "litepaper nav link style keeps a readable text size",
  );
  assert(
    !css.includes("font-size: 11px;") && !css.includes("font: 700 10px"),
    "public stylesheet does not keep leftover 10px or 11px text sizes",
  );
  assert(
    css.includes(".transaction-row {") &&
      css.includes("grid-template-columns: minmax(0, 1fr) auto;") &&
      css.includes(".transaction-type {\n  display: inline-flex;\n  align-items: center;\n  padding: 5px 10px;\n  border-radius: 6px;\n  font-size: 12px;") &&
      css.includes(".transaction-details {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 8px 14px;\n  grid-column: 1 / -1;\n  color: #b3a8c2;\n  font-size: 12px;") &&
      !css.includes("font-size: 0.68rem;") &&
      !css.includes("font-size: 0.7rem;"),
    "terminal transaction history keeps a readable layout and text size",
  );
  assert(
    about.includes("A later goal is to create opportunities for transgender people") &&
      !about.includes("We want to create opportunities for transgender people"),
    "about page describes participation opportunities as a later goal",
  );
  assert(
    about.includes("any future partner organizations") &&
      organizations.includes("any future partner organizations") &&
      litepaper.includes("any future partner organizations") &&
      !about.includes("belonging to partner organizations") &&
      !organizations.includes("to partner organizations must remain") &&
      !litepaper.includes("intended for partners must be clearly distinguished"),
    "about, organizations, and litepaper do not imply current partner organizations",
  );
  assert(
    home.includes("A later goal is an inclusive space") &&
      litepaper.includes("A later goal is an inclusive space") &&
      terminal.includes("A later goal is a welcoming space") &&
      !home.includes(">An inclusive space for transgender people") &&
      !litepaper.includes(">An inclusive space for transgender people") &&
      !terminal.includes(">A welcoming space for transgender people"),
    "community pillars describe a later goal rather than a current gathering space",
  );
  assert(
    home.includes("A later goal is technology that supports transparency") &&
      litepaper.includes("A later goal is technology that supports transparency") &&
      !home.includes(">Technology that supports transparency") &&
      !litepaper.includes(">Technology that supports transparency"),
    "participation pillars describe a later goal rather than a current technology program",
  );
  assert(
    litepaper.includes("transgender people deserve the chance to connect") &&
      !litepaper.includes("deserve spaces where they can connect"),
    "litepaper introduction does not imply a current gathering space",
  );
  assert(
    /<footer[\s\S]*<a href="\/about\.html"[^>]*>ABOUT<\/a>/.test(buy),
    "quote footer links to the about page",
  );
  assert(
    faq.includes("Mint authority and freeze authority are disabled") &&
      faq.includes("Token metadata is immutable"),
    "FAQ states that mint and freeze authorities are disabled and metadata is immutable",
  );
  assert(
    home.includes("The quote stays unavailable when the public market feed lists no pair") &&
      home.includes('href="/buy.html"') &&
      !home.includes("review a market quote here and use the existing Raydium market"),
    "homepage says the market quote can stay unavailable",
  );
  assert(
    css.includes(".home-pillar a {\n  display: inline-flex;\n  align-items: center;\n  min-height: 44px;\n}"),
    "homepage pillar links keep a 44px tap target",
  );
  assert(
    buy.includes("INDICATIVE SOL QUOTE") && !buy.includes("SOL PAYMENT QUOTE"),
    "quote page labels the SOL figure as indicative rather than a payment",
  );
  assert(
    home.includes('href="/buy.html" class="home-explore-card"') &&
      home.includes("Checkout is not enabled. The indicative quote can stay unavailable."),
    "homepage explore section links the quote page",
  );
  assert(
    about.includes('href="/buy.html" class="home-explore-card"') &&
      organizations.includes('href="/buy.html" class="home-explore-card"'),
    "about and organizations explore sections link the quote page",
  );
  assert(
    !css.includes(".admin-panel") && !css.includes(".admin-layout"),
    "public stylesheet does not publish unused admin editor styles",
  );
  assert(
    litepaper.includes("This website does not place trades.") &&
      litepaper.includes('href="/buy.html"') &&
      litepaper.includes("Checkout is not enabled."),
    "litepaper says the quote page is indicative and checkout is not enabled",
  );
  assert(
    css.includes(".paper-section a {\n  display: inline-flex;\n  align-items: center;\n  min-height: 44px;"),
    "litepaper body links keep a 44px tap target",
  );
  assert(
    faq.includes('href="/buy.html" class="home-explore-card"') &&
      faq.includes('href="/terminal.html" class="home-explore-card"') &&
      faq.includes("Checkout is not enabled. The indicative quote can stay unavailable."),
    "FAQ explore section links the quote and terminal pages",
  );
  assert(
    mining.includes('href="/faq.html" class="home-explore-card"') &&
      mining.includes("Read what is live, what is planned, and what is not claimed."),
    "mining explore section links the FAQ page",
  );
  assert(
    about.includes("This website does not place trades.") &&
      about.includes('href="/buy.html"') &&
      about.includes("Checkout is not enabled."),
    "about page says the quote page is indicative and checkout is not enabled",
  );
  assert(
    css.includes(".home-vision p a {\n  display: inline-flex;\n  align-items: center;\n  min-height: 44px;"),
    "about and relaunch body links keep a 44px tap target",
  );
  assert(
    relaunch.includes("This website does not place trades.") &&
      relaunch.includes('href="/buy.html"') &&
      relaunch.includes("Checkout is not enabled."),
    "relaunch page says the quote page is indicative and checkout is not enabled",
  );
  assert(
    terminal.includes("Checkout is not enabled.") &&
      terminal.includes('href="/buy.html"') &&
      terminal.includes("This website does not place trades."),
    "terminal says checkout is not enabled and links the quote page",
  );
  assert(
    organizations.includes("This website does not place trades.") &&
      organizations.includes('href="/buy.html"') &&
      organizations.includes("Checkout is not enabled."),
    "organizations page says the quote page is indicative and checkout is not enabled",
  );
  assert(
    css.includes(".home-explore p a {\n  display: inline-flex;\n  align-items: center;\n  min-height: 44px;"),
    "organizations body links keep a 44px tap target",
  );
  assert(
    faq.includes("This website does not place trades.") &&
      faq.includes('href="/buy.html"') &&
      faq.includes("Checkout is not enabled."),
    "FAQ page says the quote page is indicative and checkout is not enabled",
  );
  assert(
    mining.includes("This website does not place trades.") &&
      mining.includes('href="/buy.html"') &&
      mining.includes("Checkout is not enabled.") &&
      mining.includes('href="/buy.html" class="home-explore-card"'),
    "mining page says the quote page is indicative and checkout is not enabled",
  );
  assert(
    notFound.includes("Checkout is not enabled.") &&
      notFound.includes("The <a href=\"/buy.html\">quote page</a> is indicative only.") &&
      notFound.includes('href="/buy.html"') &&
      notFound.includes("VIEW THE QUOTE"),
    "not-found page says checkout is not enabled and links the quote page",
  );
  assert(
    home.includes("A later goal is responsible partnerships") &&
      litepaper.includes("A later goal is responsible partnerships") &&
      terminal.includes("A later goal is to explore responsible ways to support existing community organizations."),
    "solidarity pillars describe a later goal rather than a current partnership program",
  );
  assert(
    about.includes("Explore the project.") &&
      about.includes("The official website is https://estrogen-united.vercel.app. Do not send wallet secrets to anyone claiming to represent this project."),
    "about explore section publishes the official website address",
  );
  assert(
    home.includes("See what we're building.</h2>\n        <p>The official website is https://estrogen-united.vercel.app. Do not send wallet secrets to anyone claiming to represent this project.</p>") &&
      relaunch.includes("Use the public record.</h2>\n        <p>The official website is https://estrogen-united.vercel.app. Do not send wallet secrets to anyone claiming to represent this project.</p>"),
    "homepage and relaunch explore sections publish the official website address",
  );
  assert(
    css.includes(".home-pillars > h2,\n.home-explore h2 {") &&
      css.includes(".home-pillars > p:not(.eyebrow),\n.home-explore > p:not(.eyebrow) {"),
    "inner-page pillar and explore headings keep the shared section type scale",
  );
  assert(
    notFound.includes("The address may be mistyped, or the page may have moved.") &&
      notFound.includes("The official website is https://estrogen-united.vercel.app. Do not send wallet secrets to anyone claiming to represent this project.") &&
      css.includes(".home-lead a {\n  display: inline-flex;\n  align-items: center;\n  min-height: 44px;"),
    "not-found page separates recovery, website, and quote notes",
  );

  console.log(`Public copy tests passed=${passed} failed=${failed}`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Public copy tests failed");
  process.exitCode = 1;
});
