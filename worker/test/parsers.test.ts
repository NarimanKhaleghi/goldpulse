/**
 * Parser tests against REAL captured fixtures (2026-11-28) plus synthetic
 * failure shapes (empty body, changed HTML, bad JSON, invalid numbers).
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { REGISTRY, getSource } from "../src/sources/registry.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const FIX = (name: string) => readFileSync(join(HERE, "fixtures", name), "utf-8");

const byId = (id: string) => getSource(id)!;

describe("global exchange parsers (real fixtures)", () => {
  it("parses Bybit XAUTUSDT", () => {
    const r = byId("bybit").parse(FIX("bybit.json"));
    expect(r.quotes.length).toBe(1);
    const p = Number(r.quotes[0].price);
    expect(p).toBeGreaterThan(500);
    expect(p).toBeLessThan(20000);
    expect(r.quotes[0].bid).toBeDefined();
    expect(r.quotes[0].ask).toBeDefined();
  });

  it("parses OKX XAUT-USDT", () => {
    const r = byId("okx").parse(FIX("okx.json"));
    const p = Number(r.quotes[0].price);
    expect(p).toBeGreaterThan(500);
    expect(r.quotes[0].source_updated_at).toBeDefined();
  });

  it("parses Gate.io XAUT_USDT", () => {
    const r = byId("gate").parse(FIX("gate.json"));
    const p = Number(r.quotes[0].price);
    expect(p).toBeGreaterThan(500);
    expect(r.quotes[0].bid).toBeDefined();
    expect(r.quotes[0].ask).toBeDefined();
  });

  it("parses Bitget XAUTUSDT", () => {
    const r = byId("bitget").parse(FIX("bitget.json"));
    const p = Number(r.quotes[0].price);
    expect(p).toBeGreaterThan(500);
  });

  it("parses KuCoin XAUT-USDT", () => {
    const r = byId("kucoin").parse(FIX("kucoin.json"));
    const p = Number(r.quotes[0].price);
    expect(p).toBeGreaterThan(500);
    expect(r.quotes[0].bid).toBeDefined();
    expect(r.quotes[0].ask).toBeDefined();
  });

  it("parses Binance PAXGUSDT (captured live response)", () => {
    const r = byId("binance-paxg").parse(FIX("binance-paxg.json"));
    expect(Number(r.quotes[0].price)).toBeCloseTo(3649.85, 2);
    expect(Number(r.quotes[0].bid!)).toBeCloseTo(3649.74, 2);
  });

  it("parses Bitfinex XAUT/USD array ticker", () => {
    const r = byId("bitfinex").parse(FIX("bitfinex.json"));
    const p = Number(r.quotes[0].price);
    expect(p).toBeGreaterThan(500);
    expect(r.quotes[0].bid).toBeDefined();
  });
});

describe("Wallex multi-quote parser (real fixture)", () => {
  it("extracts 4 quotes from one API call", () => {
    const r = byId("wallex").parse(FIX("wallex-markets.json"));
    const keys = r.quotes.map((q) => q.key ?? "");
    expect(keys).toEqual(["wallex-xautusdt", "wallex-xauttmn", "wallex-paxgtmn", "wallex-usdttmn"]);
    const xautusdt = Number(r.quotes[0].price);
    expect(xautusdt).toBeGreaterThan(500);
    // 1 token = 1 ozt: XAUTTMN in the millions of Toman
    expect(Number(r.quotes[1].price)).toBeGreaterThan(1e9);
    expect(Number(r.quotes[1].price)).toBeLessThan(1e11);
    // USDTTMN in the hundreds of thousands Toman
    expect(Number(r.quotes[3].price)).toBeGreaterThan(5e4);
    expect(Number(r.quotes[3].price)).toBeLessThan(5e6);
    expect(r.quotes[1].overrides?.asset_type).toBe("digital_gold");
  });
});

describe("TGJU reference parser (real fixture)", () => {
  it("extracts geram18 (Rial), geram24 (Rial), tether_gold_xaut (USD) and the crypto tether rate (Rial)", () => {
    const r = byId("tgju").parse(FIX("tgju-ajax.json"));
    expect(r.quotes.map((q) => q.key)).toEqual(["tgju-geram18", "tgju-geram24", "tgju-xaut", "tgju-usdt"]);
    // geram18 captured as 257,978,000 Rial per gram
    expect(r.quotes[0].price).toBe("257978000");
    expect(r.quotes[1].price).toBe("343967000");
    expect(Number(r.quotes[2].price)).toBeCloseTo(3652.29, 2);
    // crypto-tether-irr is Rial per USDT
    expect(r.quotes[3].price).toBe("2983680");
    expect(r.quotes[3].overrides?.asset_type).toBe("usdt");
  });
});

describe("Iranian platform HTML parsers (real fixtures)", () => {
  it("parses Hamrahgold embedded structured data (sell price 18k)", () => {
    const r = byId("hamrahgold").parse(FIX("hamrahgold.html"));
    expect(r.quotes.length).toBe(1);
    const p = Number(r.quotes[0].price);
    // sell price captured 260,420,000 IRT/gram on 2026-11-28
    expect(p).toBeGreaterThan(2.4e8);
    expect(p).toBeLessThan(2.8e8);
    expect(p).toBe(260420000);
  });

  it("parses Azki hero price with Persian digits", () => {
    const r = byId("azki").parse(FIX("azki.html"));
    const p = Number(r.quotes[0].price);
    // raw price captured ۲۵,۹۰۹,۰۰۰ IRT (Toman)/gram on 2026-11-28
    expect(p).toBeGreaterThan(2.4e7);
    expect(p).toBeLessThan(2.8e7);
    expect(p).toBe(25909000);
  });

  it("parses Gerami 18k ticker", () => {
    const r = byId("gerami").parse(FIX("gerami.html"));
    const p = Number(r.quotes[0].price);
    // raw price captured 26,005,121 IRT (Toman)/gram on 2026-11-28
    expect(p).toBeGreaterThan(2.4e7);
    expect(p).toBeLessThan(2.8e7);
    expect(p).toBe(26005121);
  });

  it("parses Taline homepage anchors for 18k and 24k references", () => {
    const r18 = byId("taline-geram18").parse(FIX("taline-home.html"));
    const r24 = byId("taline-geram24").parse(FIX("taline-home.html"));
    expect(Number(r18.quotes[0].price)).toBe(25955000);
    expect(Number(r24.quotes[0].price)).toBe(34610000);
    expect(r18.quotes[0].source_updated_at).toBeDefined();
  });
});

describe("parser failure modes", () => {
  it("throws typed errors on empty/changed/broken bodies", () => {
    const cases: Array<[string, string]> = [
      ["bybit", ""],
      ["bybit", "{}"],
      ["okx", "not-json"],
      ["okx", '{"code":"1","data":[]}'],
      ["hamrahgold", "<html><body>changed layout</body></html>"],
      ["azki", "<html></html>"],
      ["gerami", ""],
      ["taline-geram18", "<html>no anchors here</html>"],
      ["wallex", '{"result":{"symbols":{}}}'],
      ["tgju", '{"current":{}}'],
    ];
    for (const [id, body] of cases) {
      expect(() => byId(id).parse(body), `${id} with ${body.slice(0, 30)}`).toThrow();
    }
  });

  it("rejects invalid numeric strings during normalization", async () => {
    const { normalizeQuote } = await import("../src/normalizers/normalize.ts");
    expect(() =>
      normalizeQuote(byId("binance-paxg"), "binance-paxg", { price: "N/A" }, Date.now(), 10)
    ).toThrow();
  });

  it("registry integrity holds", () => {
    expect(REGISTRY.length).toBeGreaterThanOrEqual(14);
    for (const s of REGISTRY) {
      expect(s.sanity.min).toBeTruthy();
      expect(s.sanity.max).toBeTruthy();
      expect(Number(s.sanity.max)).toBeGreaterThan(Number(s.sanity.min));
    }
  });
});
