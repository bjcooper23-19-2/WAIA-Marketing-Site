import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";

const homepage = readFileSync(
  new URL("../index.html", import.meta.url),
  "utf8",
);
const hero = "assets/product-screenshots/2026-12-06/02-admin-home-desktop";

test("homepage hero is eagerly discoverable with responsive sources", () => {
  assert.match(homepage, /rel="preload"[\s\S]*as="image"/);
  assert.match(homepage, /type="image\/webp"/);
  assert.match(
    homepage,
    /imagesrcset=[\s\S]*02-admin-home-desktop-720\.webp 720w/,
  );
  assert.match(homepage, /02-admin-home-desktop-1440\.webp\s+1440w/);
  assert.match(homepage, /02-admin-home-desktop-2880\.webp\s+2880w/);
  assert.match(
    homepage,
    /src="\/assets\/product-screenshots\/2026-12-06\/02-admin-home-desktop-1440\.webp"/,
  );
  assert.match(homepage, /loading="eager"/);
  assert.match(homepage, /fetchpriority="high"/);
  assert.match(homepage, /width="1440"[\s\S]*height="900"/);
});

test("hero source files exist and below-fold images remain lazy", () => {
  for (const suffix of ["-720.webp", "-1440.webp", "-2880.webp"]) {
    assert.equal(existsSync(`${hero}${suffix}`), true, suffix);
  }
  const heroEnd = homepage.indexOf(
    "</section>",
    homepage.indexOf('class="hero"'),
  );
  const belowFold = homepage.slice(heroEnd);
  assert.ok((belowFold.match(/loading="lazy"/g) || []).length >= 1);
});

test("hero preload and image use the same responsive sizing", () => {
  const preload = homepage.match(/imagesizes="([^"]+)"/);
  const image = homepage.match(
    /<img\s+src="\/assets\/product-screenshots\/2026-12-06\/02-admin-home-desktop-1440\.webp"[\s\S]*?sizes="([^"]+)"/,
  );
  assert.ok(preload);
  assert.ok(image);
  assert.equal(preload[1], image[1]);
  assert.match(homepage, /class="hero-admin"[\s\S]*?03-admin-home-mobile-780\.webp/);
});
