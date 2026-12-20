import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const origin = "https://waia.co.uk";
const read = path => readFileSync(path, "utf8");

test("sitemap pages identify both regions and ship a local sharing image", () => {
  const urls = [...read("sitemap.xml").matchAll(/<loc\s*>([^<]+)<\/loc\s*>/g)].map(m => m[1].trim());
  assert.equal(new Set(urls).size, urls.length);
  assert.ok(urls.includes(origin + "/"));
  for (const file of readdirSync("src/content/insights").filter(f => f.endsWith(".md"))) {
    assert.ok(urls.includes(origin + "/insights/" + file.slice(0, -3) + "/"), file);
  }
  const titles = new Set();
  const descriptions = new Set();
  for (const url of urls) {
    const { pathname } = new URL(url);
    assert.equal(new URL(url).origin, origin);
    const head = read("." + pathname + "index.html").split("</head>")[0];
    assert.match(Buffer.from(head).subarray(0, 1024).toString(), /<meta charset="utf-8"/i, url);
    const one = pattern => {
      const matches = [...head.matchAll(pattern)];
      assert.equal(matches.length, 1, url + " " + pattern);
      return matches[0][1];
    };
    const meta = key => one(new RegExp('(?:property|name)="' + key + '"\\s+content="([^"]+)"', "g"));
    titles.add(one(/<title>([^<]+)<\/title>/g));
    descriptions.add(meta("description"));
    assert.equal(one(/rel="canonical"\s+href="([^"]+)"/g), url);
    assert.equal(one(/hreflang="en-GB"\s+href="([^"]+)"/g), "https://waia.co.uk" + pathname);
    assert.equal(one(/hreflang="en-US"\s+href="([^"]+)"/g), "https://waiausa.com" + pathname);
    assert.equal(meta("og:url"), url);
    assert.equal(meta("twitter:card"), "summary_large_image");
    for (const key of ["title", "description", "image", "image:alt"]) {
      assert.equal(meta("twitter:" + key), meta("og:" + key));
    }
    const image = new URL(meta("og:image"));
    assert.equal(image.origin, origin);
    const png = readFileSync("." + image.pathname);
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
    const data = JSON.parse(one(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/g));
    if (data["@type"] === "Article") {
      assert.equal(data.image, image.href);
      assert.equal(image.pathname, "/assets/social/" + pathname.split("/")[2] + ".png");
    }
  }
  assert.equal(titles.size, urls.length);
  assert.equal(descriptions.size, urls.length);
});
