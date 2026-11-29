/**
 * GoldPulse central source registry.
 *
 * Every entry below was probed on 2026-11-28 (see SOURCES.md for the full
 * research log, observed prices and robot/ToS notes). Sources whose API is
 * not reachable from our infrastructure are registered with
 * `enabled: false` and documented - never fabricated.
 */
import type { SourceDef, ParsedPrice } from "./types.ts";
import { ParseError, ERR, parseJson, jsonStr, jsonStrOpt, firstMatch, parsePriceString, fa2en } from "../parsers/common.ts";

const CHROME_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const JSON_ACCEPT = { Accept: "application/json" } as const;

// sanity bounds (normalized units): Rial/gram for gold, USDT/ozt for tokens, IRR per USDT
const S18 = { min: "100000000", max: "10000000000" }; // 1e8..1e10 IRR/gram (18k)
const S24 = { min: "130000000", max: "13000000000" }; // 1e8 * 4/3 .. 1e10 * 4/3
const SDIGITAL = { min: "130000000", max: "13000000000" }; // 24k digital gold, IRR/gram
const SXAUT = { min: "500", max: "20000" }; // USDT per ozt
const SUSDT = { min: "100000", max: "10000000" }; // IRR per USDT

export const REGISTRY: SourceDef[] = [
  // ================= Global XAUT/USDT markets (verified 2026-11-28) =================
  {
    source_id: "bybit",
    platform_name: "Bybit",
    website_url: "https://www.bybit.com",
    price_page_url: "https://www.bybit.com/trade/spot/XAUT/USDT",
    logo_url: "https://www.bybit.com/favicon.ico",
    acquisition_method: "json_api",
    asset_type: "global_xaut",
    purity: 24,
    weight_unit: "ozt",
    currency: "USDT",
    price_type: "last",
    enabled: true,
    update_interval_sec: 60,
    timeout_ms: 6000,
    attempts: 2,
    sanity: SXAUT,
    verified_at: "2026-11-28",
    max_bytes: 200_000,
    request: {
      url: "https://api.bybit.com/v5/market/tickers?category=spot&symbol=XAUTUSDT",
      headers: { ...JSON_ACCEPT, "User-Agent": CHROME_UA },
    },
    parse(body) {
      const j = parseJson<Record<string, unknown>>(body);
      if (jsonStr(j, "retCode") !== "0") throw new ParseError(ERR.UNEXPECTED_SHAPE, `bybit retCode=${jsonStr(j, "retCode")}`);
      const t = jsonStr(j, "result.list.0.lastPrice");
      const bid = jsonStrOpt(j, "result.list.0.bid1Price");
      const ask = jsonStrOpt(j, "result.list.0.ask1Price");
      return { quotes: [{ price: t, bid, ask, volume: jsonStrOpt(j, "result.list.0.volume24h") }] };
    },
  },
  {
    source_id: "okx",
    platform_name: "OKX",
    website_url: "https://www.okx.com",
    price_page_url: "https://www.okx.com/trade-spot/xaut-usdt",
    logo_url: "https://www.okx.com/favicon.ico",
    acquisition_method: "json_api",
    asset_type: "global_xaut",
    purity: 24,
    weight_unit: "ozt",
    currency: "USDT",
    price_type: "last",
    enabled: true,
    update_interval_sec: 60,
    timeout_ms: 6000,
    attempts: 2,
    sanity: SXAUT,
    verified_at: "2026-11-28",
    max_bytes: 100_000,
    request: {
      url: "https://www.okx.com/api/v5/market/ticker?instId=XAUT-USDT",
      headers: { ...JSON_ACCEPT, "User-Agent": CHROME_UA },
    },
    parse(body) {
      const j = parseJson<Record<string, unknown>>(body);
      if (jsonStr(j, "code") !== "0") throw new ParseError(ERR.UNEXPECTED_SHAPE, "okx code!=0");
      return {
        quotes: [{
          price: jsonStr(j, "data.0.last"),
          bid: jsonStrOpt(j, "data.0.bidPx"),
          ask: jsonStrOpt(j, "data.0.askPx"),
          volume: jsonStrOpt(j, "data.0.volCcy24h"),
          source_updated_at: tsToISO(jsonStrOpt(j, "data.0.ts")),
        }],
      };
    },
  },
  {
    source_id: "gate",
    platform_name: "Gate.io",
    website_url: "https://www.gate.io",
    price_page_url: "https://www.gate.io/trade/XAUT_USDT",
    logo_url: "https://www.gate.io/favicon.ico",
    acquisition_method: "json_api",
    asset_type: "global_xaut",
    purity: 24,
    weight_unit: "ozt",
    currency: "USDT",
    price_type: "last",
    enabled: true,
    update_interval_sec: 60,
    timeout_ms: 6000,
    attempts: 2,
    sanity: SXAUT,
    verified_at: "2026-11-28",
    max_bytes: 100_000,
    request: {
      url: "https://api.gateio.ws/api/v4/spot/tickers?currency_pair=XAUT_USDT",
      headers: { ...JSON_ACCEPT, "User-Agent": CHROME_UA },
    },
    parse(body) {
      const j = parseJson<Array<Record<string, unknown>>>(body);
      if (!Array.isArray(j) || j.length === 0) throw new ParseError(ERR.EMPTY_BODY, "gate empty ticker array");
      return {
        quotes: [{
          price: String(j[0].last),
          bid: j[0].highest_bid != null ? String(j[0].highest_bid) : undefined,
          ask: j[0].lowest_ask != null ? String(j[0].lowest_ask) : undefined,
          volume: j[0].base_volume != null ? String(j[0].base_volume) : undefined,
        }],
      };
    },
  },
  {
    source_id: "bitget",
    platform_name: "Bitget",
    website_url: "https://www.bitget.com",
    price_page_url: "https://www.bitget.com/spot/XAUTUSDT",
    logo_url: "https://www.bitget.com/favicon.ico",
    acquisition_method: "json_api",
    asset_type: "global_xaut",
    purity: 24,
    weight_unit: "ozt",
    currency: "USDT",
    price_type: "last",
    // Cloudflare egress receives HTTP 403 from api.bitget.com (verified 2026-11-29).
    // Kept registered with a working parser; enable again only after a live probe succeeds.
    enabled: false,
    update_interval_sec: 60,
    timeout_ms: 6000,
    attempts: 2,
    sanity: SXAUT,
    verified_at: "2026-11-28",
    notes: "Blocked from Cloudflare egress: HTTP 403. Parser verified against a captured fixture; disabled until a live probe succeeds.",
    max_bytes: 100_000,
    request: {
      url: "https://api.bitget.com/api/v2/spot/market/tickers?symbol=XAUTUSDT",
      headers: { ...JSON_ACCEPT, "User-Agent": CHROME_UA },
    },
    parse(body) {
      const j = parseJson<Record<string, unknown>>(body);
      if (jsonStr(j, "code") !== "00000") throw new ParseError(ERR.UNEXPECTED_SHAPE, "bitget code!=00000");
      return {
        quotes: [{
          price: jsonStr(j, "data.0.lastPr"),
          bid: jsonStrOpt(j, "data.0.bidPr"),
          ask: jsonStrOpt(j, "data.0.askPr"),
          volume: jsonStrOpt(j, "data.0.baseVolume"),
          source_updated_at: tsToISO(jsonStrOpt(j, "data.0.ts")),
        }],
      };
    },
  },
  {
    source_id: "kucoin",
    platform_name: "KuCoin",
    website_url: "https://www.kucoin.com",
    price_page_url: "https://www.kucoin.com/trade/XAUT-USDT",
    logo_url: "https://www.kucoin.com/favicon.ico",
    acquisition_method: "json_api",
    asset_type: "global_xaut",
    purity: 24,
    weight_unit: "ozt",
    currency: "USDT",
    price_type: "last",
    enabled: true,
    update_interval_sec: 60,
    timeout_ms: 6000,
    attempts: 2,
    sanity: SXAUT,
    verified_at: "2026-11-28",
    max_bytes: 60_000,
    request: {
      url: "https://api.kucoin.com/api/v1/market/orderbook/level1?symbol=XAUT-USDT",
      headers: { ...JSON_ACCEPT, "User-Agent": CHROME_UA },
    },
    parse(body) {
      const j = parseJson<Record<string, unknown>>(body);
      if (jsonStr(j, "code") !== "200000") throw new ParseError(ERR.UNEXPECTED_SHAPE, "kucoin code!=200000");
      return {
        quotes: [{
          price: jsonStr(j, "data.price"),
          bid: jsonStrOpt(j, "data.bestBid"),
          ask: jsonStrOpt(j, "data.bestAsk"),
          source_updated_at: tsToISO(jsonStrOpt(j, "data.time")),
        }],
      };
    },
  },
  {
    source_id: "wallex",
    platform_name: "Wallex (والکس)",
    website_url: "https://wallex.ir",
    price_page_url: "https://wallex.ir/markets",
    logo_url: "https://wallex.ir/favicon.ico",
    acquisition_method: "json_api",
    asset_type: "usdt", // registry-level default; parse() overrides per quote
    weight_unit: "ozt",
    currency: "IRT",
    price_type: "last",
    // Cloudflare egress receives HTTP 403 / 525 from api.wallex.ir (verified 2026-11-29).
    enabled: false,
    update_interval_sec: 60,
    timeout_ms: 7000,
    attempts: 2,
    sanity: SUSDT,
    verified_at: "2026-11-28",
    notes: "One API call yields 4 quotes (XAUT/USDT, XAUT/TMN, PAXG/TMN, USDT/TMN), but api.wallex.ir is blocked from Cloudflare egress (HTTP 403/525). Disabled; USDT/IRR is covered by TGJU crypto-tether-irr and 24k by TGJU/Taline references.",
    max_bytes: 1_500_000,
    request: {
      url: "https://api.wallex.ir/v1/markets",
      headers: { ...JSON_ACCEPT, "User-Agent": CHROME_UA },
    },
    parse(body) {
      const j = parseJson<Record<string, unknown>>(body);
      const get = (sym: string, path: string) => {
        try {
          return jsonStr(j, `result.symbols.${sym}.${path}`);
        } catch {
          throw new ParseError(ERR.UNEXPECTED_SHAPE, `wallex missing ${sym}.${path}`);
        }
      };
      const quotes: ParsedPrice[] = [
        {
          key: "wallex-xautusdt",
          price: get("XAUTUSDT", "stats.lastPrice"),
          overrides: { asset_type: "global_xaut", weight_unit: "ozt", currency: "USDT", purity: 24, sanity: SXAUT },
        },
        {
          key: "wallex-xauttmn",
          price: get("XAUTTMN", "stats.lastPrice"),
          overrides: { asset_type: "digital_gold", weight_unit: "ozt", currency: "IRT", purity: 24, sanity: SDIGITAL },
        },
        {
          key: "wallex-paxgtmn",
          price: get("PAXGTMN", "stats.lastPrice"),
          overrides: { asset_type: "digital_gold", weight_unit: "ozt", currency: "IRT", purity: 24, sanity: SDIGITAL },
        },
        {
          key: "wallex-usdttmn",
          price: get("USDTTMN", "stats.lastPrice"),
          overrides: { asset_type: "usdt", weight_unit: "gram", currency: "IRT", price_type: "last", sanity: SUSDT },
        },
      ];
      return { quotes };
    },
  },
  {
    source_id: "binance-paxg",
    platform_name: "Binance (PAXG)",
    website_url: "https://www.binance.com",
    price_page_url: "https://www.binance.com/en/trade/PAXG_USDT",
    logo_url: "https://www.binance.com/favicon.ico",
    acquisition_method: "json_api",
    asset_type: "global_paxg",
    purity: 24,
    weight_unit: "ozt",
    currency: "USDT",
    price_type: "last",
    // Cloudflare egress receives HTTP 403 from api.binance.com (verified 2026-11-29).
    enabled: false,
    update_interval_sec: 60,
    timeout_ms: 6000,
    attempts: 2,
    sanity: SXAUT,
    verified_at: "2026-11-28",
    notes: "Reference token market (PAXG), excluded from the XAUT average. Blocked from Cloudflare egress (HTTP 403) and sometimes 451 elsewhere; disabled until a live probe succeeds.",
    max_bytes: 100_000,
    request: {
      url: "https://api.binance.com/api/v3/ticker/24hr?symbol=PAXGUSDT",
      headers: { ...JSON_ACCEPT, "User-Agent": CHROME_UA },
    },
    parse(body) {
      const j = parseJson<Record<string, unknown>>(body);
      return {
        quotes: [{
          price: jsonStr(j, "lastPrice"),
          bid: jsonStrOpt(j, "bidPrice"),
          ask: jsonStrOpt(j, "askPrice"),
          volume: jsonStrOpt(j, "volume"),
        }],
      };
    },
  },
  {
    source_id: "bitfinex",
    platform_name: "Bitfinex (XAUT/USD)",
    website_url: "https://www.bitfinex.com",
    price_page_url: "https://www.bitfinex.com/t/XAUT:USD",
    logo_url: "https://www.bitfinex.com/favicon.ico",
    acquisition_method: "json_api",
    asset_type: "global_ref",
    purity: 24,
    weight_unit: "ozt",
    currency: "USD",
    price_type: "last",
    enabled: true,
    update_interval_sec: 60,
    timeout_ms: 6000,
    attempts: 2,
    sanity: SXAUT,
    verified_at: "2026-11-28",
    notes: "USD-denominated reference market; excluded from XAUT/USDT average.",
    max_bytes: 20_000,
    request: {
      url: "https://api-pub.bitfinex.com/v2/ticker/tXAUT:USD",
      headers: { ...JSON_ACCEPT, "User-Agent": CHROME_UA },
    },
    parse(body) {
      const j = parseJson<unknown[]>(body);
      if (!Array.isArray(j) || j.length < 11) throw new ParseError(ERR.UNEXPECTED_SHAPE, "bitfinex ticker shape");
      const [bid, , ask, , , , last, vol] = j.map(String);
      return { quotes: [{ price: last, bid, ask, volume: vol }] };
    },
  },

  // ================= Iranian reference prices (verified 2026-11-28) =================
  {
    source_id: "tgju",
    platform_name: "TGJU (مرجع)",
    website_url: "https://www.tgju.org",
    price_page_url: "https://www.tgju.org/profile/geram18",
    logo_url: "https://www.tgju.org/favicon.ico",
    acquisition_method: "json_api",
    asset_type: "gold_ref",
    weight_unit: "gram",
    currency: "IRR",
    price_type: "reference",
    enabled: true,
    update_interval_sec: 120,
    timeout_ms: 8000,
    attempts: 2,
    sanity: S18,
    verified_at: "2026-11-28",
    notes: "call1.tgju.org/ajax.json; geram18/geram24 are RIAL per gram (verified vs market), tether_gold_xaut is USD per ozt.",
    max_bytes: 300_000,
    request: { url: "https://call1.tgju.org/ajax.json", headers: { ...JSON_ACCEPT, "User-Agent": CHROME_UA } },
    parse(body) {
      const j = parseJson<Record<string, unknown>>(body);
      const cur = (k: string) => {
        const container = j as { current?: Record<string, { p?: unknown } | undefined> | undefined };
        const obj = container.current?.[k];
        if (!obj || obj.p == null) throw new ParseError(ERR.UNEXPECTED_SHAPE, `tgju missing current.${k}.p`);
        return parsePriceString(String(obj.p));
      };
      return {
        quotes: (() => {
          const quotes: ParsedPrice[] = [
            {
              key: "tgju-geram18",
              price: cur("geram18"),
              overrides: { asset_type: "gold_ref", purity: 18, weight_unit: "gram", currency: "IRR", sanity: S18 },
            },
            {
              key: "tgju-geram24",
              price: cur("geram24"),
              overrides: { asset_type: "gold_ref", purity: 24, weight_unit: "gram", currency: "IRR", sanity: S24 },
            },
            {
              key: "tgju-xaut",
              price: cur("tether_gold_xaut"),
              overrides: { asset_type: "global_ref", purity: 24, weight_unit: "ozt", currency: "USD", sanity: SXAUT },
            },
          ];
          // Optional: TGJU's crypto-market tether rate is quoted in RIAL
          // (unlike the ambiguous `usdt-irr` field). If the field disappears,
          // keep serving the gold quotes instead of failing the whole source.
          const usdt = (j as { current?: Record<string, { p?: unknown } | undefined> }).current?.["crypto-tether-irr"];
          if (usdt?.p != null) {
            quotes.push({
              key: "tgju-usdt",
              price: parsePriceString(String(usdt.p)),
              overrides: { asset_type: "usdt", weight_unit: "gram", currency: "IRR", sanity: SUSDT },
            });
          }
          return quotes;
        })(),
      };
    },
  },
  {
    source_id: "taline-geram18",
    platform_name: "طلاین (مرجع ۱۸ع)",
    website_url: "https://taline.ir",
    price_page_url: "https://taline.ir/",
    logo_url: "https://taline.ir/favicon.ico",
    acquisition_method: "html_ssr",
    asset_type: "gold_ref",
    purity: 18,
    weight_unit: "gram",
    currency: "IRT",
    price_type: "reference",
    enabled: true,
    update_interval_sec: 300,
    timeout_ms: 8000,
    attempts: 2,
    sanity: S18,
    verified_at: "2026-11-28",
    notes: "Homepage shows labeled sections (طلای 18 عیار / 24 عیار) with LiteSpeed ESI-rendered prices + cache timestamp. /goldprice/geramNN returned 403 on 2026-11-28.",
    max_bytes: 500_000,
    request: { url: "https://taline.ir/", headers: { "User-Agent": CHROME_UA } },
    parse(body) {
      if (body.trim().length === 0) throw new ParseError(ERR.EMPTY_BODY, "taline empty body");
      const anchor = "طلای 18 عیار";
      const idx = body.indexOf(anchor);
      if (idx < 0) throw new ParseError(ERR.NO_MATCH, "taline 18k anchor not found");
      const window = body.slice(idx, idx + 1200);
      const price = firstMatch(window, [/esi-shortcode\s*-->\s*([\d,]+)\s*<!--/, /([\d]{2},[\d]{3},[\d]{3})/]);
      const cacheTs = /Block cached by LiteSpeed Cache [^ ]+ on ([\d-]+ [\d:]+)/.exec(window)?.[1];
      return { quotes: [{ price, source_updated_at: cacheTs ? `${cacheTs.replace(" ", "T")}+03:30` : undefined }] };
    },
  },
  {
    source_id: "taline-geram24",
    platform_name: "طلاین (مرجع ۲۴ع)",
    website_url: "https://taline.ir",
    price_page_url: "https://taline.ir/",
    logo_url: "https://taline.ir/favicon.ico",
    acquisition_method: "html_ssr",
    asset_type: "gold_ref",
    purity: 24,
    weight_unit: "gram",
    currency: "IRT",
    price_type: "reference",
    enabled: true,
    update_interval_sec: 300,
    timeout_ms: 8000,
    attempts: 2,
    sanity: S24,
    verified_at: "2026-11-28",
    max_bytes: 500_000,
    request: { url: "https://taline.ir/", headers: { "User-Agent": CHROME_UA } },
    parse(body) {
      if (body.trim().length === 0) throw new ParseError(ERR.EMPTY_BODY, "taline empty body");
      const anchor = "طلای 24 عیار";
      const idx = body.indexOf(anchor);
      if (idx < 0) throw new ParseError(ERR.NO_MATCH, "taline 24k anchor not found");
      const window = body.slice(idx, idx + 1200);
      const price = firstMatch(window, [/esi-shortcode\s*-->\s*([\d,]+)\s*<!--/, /([\d]{2},[\d]{3},[\d]{3})/]);
      return { quotes: [{ price }] };
    },
  },

  // ================= Iranian online gold platforms (verified 2026-11-28) =================
  {
    source_id: "hamrahgold",
    platform_name: "همراه گلد",
    website_url: "https://hamrahgold.com",
    price_page_url: "https://hamrahgold.com/",
    logo_url: "https://hamrahgold.com/favicon.ico",
    acquisition_method: "html_ssr",
    asset_type: "platform_gold",
    purity: 18,
    weight_unit: "gram",
    currency: "IRR",
    price_type: "sell",
    price_basis_note: "قیمت فروش به مشتری (sell) از داده ساختاریافته صفحه — واحد ریال (تأییدشده با مقایسه متقاطع بازار در ۲۰۲۶-۱۱-۲۸).",
    enabled: true,
    update_interval_sec: 60,
    timeout_ms: 8000,
    attempts: 2,
    sanity: S18,
    verified_at: "2026-11-28",
    max_bytes: 600_000,
    request: { url: "https://hamrahgold.com/", headers: { "User-Agent": CHROME_UA } },
    parse(body) {
      if (body.trim().length === 0) throw new ParseError(ERR.EMPTY_BODY, "hamrahgold empty body");
      // JSON is embedded with escaped quotes (\u0022) - unescape, then match.
      const clean = body.replace(/\\u0022/g, '"');
      const m = /gold18k[\s\S]{0,600}?"buy"\s*:\s*(\d{8,14})[\s\S]{0,80}?"sell"\s*:\s*(\d{8,14})/.exec(clean);
      if (!m) throw new ParseError(ERR.NO_MATCH, "hamrahgold gold18k block not found");
      return { quotes: [{ price: m[2], volume: undefined }] };
    },
  },
  {
    source_id: "azki",
    platform_name: "ازکی سرمایه",
    website_url: "https://azkisarmayeh.com",
    price_page_url: "https://azkisarmayeh.com/gold",
    logo_url: "https://azkisarmayeh.com/favicon.ico",
    acquisition_method: "html_ssr",
    asset_type: "platform_gold",
    purity: 18,
    weight_unit: "gram",
    currency: "IRT",
    price_type: "last",
    price_basis_note: "قیمت لحظه‌ای نمایش‌داده‌شده در کارت اصلی صفحه طلا (برچسب خرید/فروش جدا ندارد).",
    enabled: true,
    update_interval_sec: 60,
    timeout_ms: 8000,
    attempts: 2,
    sanity: S18,
    verified_at: "2026-11-28",
    max_bytes: 600_000,
    request: { url: "https://azkisarmayeh.com/gold", headers: { "User-Agent": CHROME_UA } },
    parse(body) {
      if (body.trim().length === 0) throw new ParseError(ERR.EMPTY_BODY, "azki empty body");
      const m = /azki-hero-price-digits[^>]*>\s*([\d۰-۹,٬]+)\s*</.exec(body);
      if (!m) throw new ParseError(ERR.NO_MATCH, "azki hero price not found");
      return { quotes: [{ price: fa2en(m[1]).replace(/,/g, "") }] };
    },
  },
  {
    source_id: "gerami",
    platform_name: "گرمی",
    website_url: "https://gerami.com",
    price_page_url: "https://gerami.com/gold/",
    logo_url: "https://gerami.com/favicon.ico",
    acquisition_method: "html_ssr",
    asset_type: "platform_gold",
    purity: 18,
    weight_unit: "gram",
    currency: "IRT",
    price_type: "last",
    price_basis_note: "قیمت لایو نمایش‌داده‌شده کنار عنوان «طلای ۱۸ عیار»؛ برچسب خرید/فروش در SSR مشخص نیست.",
    enabled: true,
    update_interval_sec: 60,
    timeout_ms: 8000,
    attempts: 2,
    sanity: S18,
    verified_at: "2026-11-28",
    max_bytes: 400_000,
    request: { url: "https://gerami.com/gold/", headers: { "User-Agent": CHROME_UA } },
    parse(body) {
      if (body.trim().length === 0) throw new ParseError(ERR.EMPTY_BODY, "gerami empty body");
      const m = /طلای ۱۸ عیار[\s\S]{0,260}?>([\d۰-۹,٬]{9,})</.exec(body);
      if (!m) throw new ParseError(ERR.NO_MATCH, "gerami 18k ticker not found");
      return { quotes: [{ price: fa2en(m[1]).replace(/,/g, "") }] };
    },
  },

  // ============ Registered but NOT verifiable from our infra (disabled) ============
  // Reason documented in SOURCES.md; enable only after a live verification run.
  {
    source_id: "digikala-gold",
    platform_name: "دیجی‌کالا گلد",
    website_url: "https://www.digikala.com",
    price_page_url: "https://www.digikala.com/wealth/landing/digital-gold/",
    acquisition_method: "html_ssr",
    asset_type: "platform_gold",
    purity: 18,
    weight_unit: "milligram",
    currency: "IRR",
    price_type: "sell",
    price_basis_note: "قیمت به ریال برای هر میلی‌گرم؛ 403 از زیرساخت ما (حفاظت ربات) - نیاز به تأیید زنده.",
    enabled: false,
    update_interval_sec: 120,
    timeout_ms: 8000,
    attempts: 2,
    sanity: S18,
    notes: "Price 261,136 IRR/mg observed 2026-11-28 via rendered page; parser heuristic pending.",
    max_bytes: 800_000,
    request: { url: "https://www.digikala.com/wealth/landing/digital-gold/", headers: { "User-Agent": CHROME_UA } },
    parse(body) {
      if (body.trim().length === 0) throw new ParseError(ERR.EMPTY_BODY, "digikala empty body");
      // heuristic: __NEXT_DATA__ price fields (rial per milligram)
      const m = /"(?:rialPricePerMg|pricePerMilligram|rialPerMilligram|price)"\s*:\s*"?(\d{6,})"?/.exec(body);
      if (!m) throw new ParseError(ERR.NO_MATCH, "digikala price field not found");
      return { quotes: [{ price: m[1] }] };
    },
  },
  {
    source_id: "melligold",
    platform_name: "ملی گلد",
    website_url: "https://melligold.com",
    price_page_url: "https://melligold.com/",
    logo_url: "https://melligold.com/favicon.ico",
    acquisition_method: "html_ssr",
    asset_type: "platform_gold",
    purity: 18,
    weight_unit: "gram",
    currency: "IRT",
    price_type: "sell",
    price_basis_note: "کارت اصلی صفحه؛ نیاز به تأیید نهایی برچسب خرید/فروش پس از دسترسی زنده (ArvanCloud cookie-challenge از زیرساخت ما).",
    enabled: false,
    update_interval_sec: 60,
    timeout_ms: 8000,
    attempts: 2,
    sanity: S18,
    notes: "Observed 25,875,221 IRT/gram 18k on 2026-11-28 via rendered page; blocked by ArvanCloud cookie challenge here.",
    max_bytes: 700_000,
    request: { url: "https://melligold.com/", headers: { "User-Agent": CHROME_UA } },
    parse(body) {
      if (body.trim().length === 0) throw new ParseError(ERR.EMPTY_BODY, "melligold empty body");
      // hero card big number followed by تومان (Persian digits)
      const m = /text-\[1\.5rem\][^>]*>\s*([\u06F0-\u06F9][\u06F0-\u06F9٬,]+)\s*<[^>]*>[^<]*<span[^>]*>تومان/.exec(body);
      if (!m) throw new ParseError(ERR.NO_MATCH, "melligold hero price not found");
      return { quotes: [{ price: fa2en(m[1]).replace(/,/g, "").replace(/٬/g, "") }] };
    },
  },
  {
    source_id: "nobitex",
    platform_name: "Nobitex (نوبیتکس)",
    website_url: "https://nobitex.ir",
    price_page_url: "https://nobitex.ir/market/",
    acquisition_method: "json_api",
    asset_type: "digital_gold",
    purity: 24,
    weight_unit: "ozt",
    currency: "IRR",
    price_type: "last",
    enabled: false,
    update_interval_sec: 60,
    timeout_ms: 7000,
    attempts: 2,
    sanity: S24,
    notes: "api.nobitex.ir unreachable from sandbox (connection refused, likely geo/IP policy). Enable after live CF verification.",
    max_bytes: 100_000,
    request: {
      url: "https://api.nobitex.ir/market/stats?srcCurrency=xaut&dstCurrency=rls",
      method: "POST",
      body: "srcCurrency=xaut&dstCurrency=rls",
      headers: { ...JSON_ACCEPT, "User-Agent": CHROME_UA },
    },
    parse(body) {
      const j = parseJson<Record<string, unknown>>(body);
      const last = jsonStr(j, "stats.xaut-rls.latest");
      return { quotes: [{ price: last, overrides: { currency: "IRR" } }] };
    },
  },
];

function tsToISO(ms?: string): string | undefined {
  if (!ms) return undefined;
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return new Date(n).toISOString();
}

export function getSource(sourceId: string): SourceDef | undefined {
  return REGISTRY.find((s) => s.source_id === sourceId);
}

/** Uniqueness + shape validation used by tests. */
export function validateRegistry(): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const s of REGISTRY) {
    if (ids.has(s.source_id)) problems.push(`duplicate source_id: ${s.source_id}`);
    ids.add(s.source_id);
    for (const f of ["website_url", "price_page_url"] as const) {
      if (!/^https:\/\//.test(s[f])) problems.push(`${s.source_id}: ${f} must be https`);
    }
    if (s.enabled && (!s.request?.url?.startsWith("https://") || typeof s.parse !== "function")) {
      problems.push(`${s.source_id}: enabled source needs https request url and parse()`);
    }
    if (s.update_interval_sec < 60) problems.push(`${s.source_id}: interval < 60s not supported by cron`);
    if (Number(s.sanity.min) <= 0 || Number(s.sanity.max) <= Number(s.sanity.min)) {
      problems.push(`${s.source_id}: invalid sanity bounds`);
    }
  }
  return problems;
}
