/*   Works for all nine sections, driven by the "chart" block in Sections.js */
sap.ui.define([
  "sap/ui/core/Control",
  "sap/ui/core/Locale",
  "sap/ui/core/format/NumberFormat",
  "./Sections"
], function (Control, Locale, NumberFormat, Sections) {
  "use strict";

  var oNum = NumberFormat.getFloatInstance({ minFractionDigits: 2, maxFractionDigits: 2, groupingEnabled: true }, new Locale("en-US"));
  var PALETTE = ["#6f9bdc", "#f0b36a", "#6fbf95", "#a58fd6", "#6cc1cf", "#e08c84"];
  var NEGATIVE = "#e38b84";
  /* [background, accent line, text] - same tones as the report table headers */
  var CARD_STYLE = [
    ["#cbdff5", "#2a5fb4", "#173a6b"],
    ["#c4e4d3", "#1f7a4e", "#124a30"],
    ["#fad8b2", "#a8590d", "#6b3607"],
    ["#d1d3f1", "#6a4bb8", "#33267a"]
  ];

  /* mix a hex colour with white (0 = same, 1 = white) */
  function lighten(sHex, n) {
    var v = parseInt(sHex.slice(1), 16);
    var mix = function (c) { return Math.round(c + (255 - c) * n); };
    return "#" + [v >> 16, (v >> 8) & 255, v & 255].map(function (c) { return ("0" + mix(c).toString(16)).slice(-2); }).join("");
  }

  function el(oRm, sClass, sText, mStyle, sTitle) {
    oRm.openStart("div");
    if (sClass) { oRm.class(sClass); }
    if (sTitle) { oRm.attr("title", sTitle); }
    Object.keys(mStyle || {}).forEach(function (k) { oRm.style(k, mStyle[k]); });
    oRm.openEnd();
    if (sText !== undefined && sText !== null) { oRm.text(sText); }
    oRm.close("div");
  }

  function open(oRm, sClass, mStyle) {
    oRm.openStart("div");
    if (sClass) { oRm.class(sClass); }
    Object.keys(mStyle || {}).forEach(function (k) { oRm.style(k, mStyle[k]); });
    oRm.openEnd();
  }

  function close(oRm) { oRm.close("div"); }

  /* numbers shared by all parts */
  function context(oSec, aRows) {
    var mRows = {};
    (aRows || []).forEach(function (r) { mRows[r.SrNo] = r; });
    var ctx = { sec: oSec, cfg: oSec.chart, bar: oSec.chart.bar };
    ctx.val = function (sSr, sField) { return Number((mRows[sSr] || {})[sField] || 0); };
    ctx.name = function (sSr) { return (mRows[sSr] || {}).Particulars || sSr; };
    ctx.hasData = Object.keys(mRows).some(function (k) {
      return Sections.fields(oSec).some(function (f) { return ctx.val(k, f) !== 0; });
    });

    ctx.series = [];
    if (ctx.bar.s1) { ctx.series.push({ label: ctx.bar.s1[0], field: ctx.bar.s1[1], color: "#d3e1f6" }); }
    ctx.series.push({ label: ctx.bar.s2[0], field: ctx.bar.s2[1], color: lighten(oSec.color, 0.25) });
    ctx.max = 0;
    ctx.bar.rows.forEach(function (sr) {
      ctx.series.forEach(function (s) { ctx.max = Math.max(ctx.max, Math.abs(ctx.val(sr, s.field))); });
    });

    var oPie = ctx.cfg.donut;
    ctx.parts = oPie.rows.map(function (sr, i) {
      return { label: ctx.name(sr), value: Math.abs(ctx.val(sr, oPie.field)), color: PALETTE[i % PALETTE.length] };
    });
    ctx.sum = ctx.parts.reduce(function (n, p) { return n + p.value; }, 0);
    return ctx;
  }

  /* summary cards, shown as a 2 x 2 block beside the chart */
  function cardBlock(oRm, ctx) {
    open(oRm, "misCardSide");
    ctx.cfg.cards.forEach(function (aCard, i) {
      var oLook = CARD_STYLE[i % CARD_STYLE.length];
      open(oRm, "misCard", { "background": oLook[0], "border-left": "4px solid " + oLook[1], "color": oLook[2] });
      el(oRm, "misCardLabel", aCard[0]);
      el(oRm, "misCardValue", oNum.format(ctx.val(aCard[1], aCard[2])));
      el(oRm, "misCardNote", "Rs.in Lacs");
      close(oRm);
    });
    close(oRm);
  }

  function barBox(oRm, ctx) {
    open(oRm, "misBox misWide");
    el(oRm, "misTitle", ctx.bar.title);
    open(oRm, "misLegendLine");
    ctx.series.forEach(function (s) {
      open(oRm, "misKey");
      el(oRm, "misSwatch", null, { "background": s.color });
      el(oRm, "", s.label);
      close(oRm);
    });
    close(oRm);
    open(oRm, "misPlot");
    ctx.bar.rows.forEach(function (sr) {
      open(oRm, "misBarGroup");
      ctx.series.forEach(function (s) {
        var n = ctx.val(sr, s.field);
        var nHeight = ctx.max ? Math.round(Math.abs(n) * 84 / ctx.max) : 0;
        var sColor = n < 0 && s.field === ctx.bar.s2[1] ? NEGATIVE : s.color;   // negative actuals in red
        open(oRm, "misBar", { "height": nHeight + "%", "background": sColor });
        el(oRm, "misBarText", oNum.format(n), null, ctx.name(sr) + " - " + s.label + ": " + oNum.format(n));
        close(oRm);
      });
      close(oRm);
    });
    close(oRm);
    open(oRm, "misAxis");
    ctx.bar.rows.forEach(function (sr) { el(oRm, "", ctx.name(sr), null, ctx.name(sr)); });
    close(oRm);
    close(oRm);
  }

  function donutBox(oRm, ctx) {
    /* ring drawn as SVG circles (circumference = 100, so a value is its own percentage) */
    var nFrom = 0;
    var sRings = '<circle cx="18" cy="18" r="15.9155" fill="none" stroke="#e6ecf6" stroke-width="5"/>';
    if (ctx.sum) {
      ctx.parts.forEach(function (p) {
        var nPart = p.value * 100 / ctx.sum;
        if (nPart > 0) {
          sRings += '<circle cx="18" cy="18" r="15.9155" fill="none" stroke="' + p.color + '" stroke-width="5"' +
            ' stroke-dasharray="' + nPart.toFixed(3) + ' ' + (100 - nPart).toFixed(3) + '"' +
            ' stroke-dashoffset="' + (-nFrom).toFixed(3) + '" transform="rotate(-90 18 18)"/>';
        }
        nFrom += nPart;
      });
    }
    open(oRm, "misBox misNarrow");
    el(oRm, "misTitle", ctx.cfg.donut.title);
    open(oRm, "misDonut");
    oRm.unsafeHtml('<svg viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg">' + sRings + '</svg>');
    open(oRm, "misHole");
    el(oRm, "misHoleValue", oNum.format(ctx.sum));
    el(oRm, "misHoleText", "Total");
    close(oRm);
    close(oRm);
    ctx.parts.forEach(function (p) {
      open(oRm, "misLegend");
      el(oRm, "misSwatch", null, { "background": p.color });
      el(oRm, "misGrow", p.label);
      el(oRm, "misBold", (ctx.sum ? (p.value * 100 / ctx.sum).toFixed(1) : "0.0") + "%");
      close(oRm);
    });
    close(oRm);
  }

  function periodBox(oRm, ctx) {
    var oPer = ctx.cfg.periods;
    if (!oPer) { return; }
    var nTop = oPer.fields.reduce(function (n, f) { return Math.max(n, Math.abs(ctx.val(oPer.row, f[1]))); }, 0);
    open(oRm, "misBox misNarrow misMid");
    el(oRm, "misTitle", oPer.title);
    oPer.fields.forEach(function (f) {
      var n = ctx.val(oPer.row, f[1]);
      open(oRm, "misHRow");
      el(oRm, "misHLabel", f[0]);
      open(oRm, "misTrack");
      el(oRm, "misFill", null, { "width": (nTop ? Math.abs(n) * 100 / nTop : 0) + "%", "background": lighten(ctx.sec.color, 0.25) });
      close(oRm);
      el(oRm, "misHValue", oNum.format(n));
      close(oRm);
    });
    close(oRm);
  }

  function meterBox(oRm, ctx) {
    var oBar = ctx.bar;
    if (!oBar.meter) { return; }
    open(oRm, "misBox misNarrow misMid");
    el(oRm, "misTitle", oBar.s2[0] + " as % of " + oBar.s1[0]);
    oBar.rows.forEach(function (sr) {
      var nPlan = ctx.val(sr, oBar.s1[1]);
      var nPct = nPlan ? ctx.val(sr, oBar.s2[1]) * 100 / nPlan : null;
      open(oRm, "misLegend");
      el(oRm, "misGrow", ctx.name(sr));
      el(oRm, "misBold", nPct === null ? "-" : Math.round(nPct) + "%");
      close(oRm);
      open(oRm, "misTrack misThin");
      el(oRm, "misFill", null, { "width": Math.max(0, Math.min(nPct || 0, 100)) + "%", "background": lighten(ctx.sec.color, 0.25) });
      close(oRm);
    });
    close(oRm);
  }

  function summary(oRm, ctx) {
    open(oRm, "misSummary");
    el(oRm, "misTitle", "Summary");
    if (!ctx.hasData) {
      el(oRm, "", "Summary appears after data is read.");
    } else {
      var oBig = ctx.parts.slice().sort(function (a, b) { return b.value - a.value; })[0];
      if (ctx.sum) {
        el(oRm, "", oBig.label + " is the largest part: " + (oBig.value * 100 / ctx.sum).toFixed(1) + "% of " + oNum.format(ctx.sum) + " lacs.");
      }
      if (ctx.bar.meter) {
        var nAop = 0;
        ctx.bar.rows.forEach(function (sr) { nAop += ctx.val(sr, ctx.bar.s1[1]); });
        if (!nAop) { el(oRm, "", "AOP values are not available, so achievement cannot be calculated."); }
      }
    }
    close(oRm);
  }

  return Control.extend("zfinmis.ext.control.MisChart", {
    metadata: {
      properties: {
        section: { type: "string", defaultValue: "" },
        rows: { type: "object", defaultValue: null }
      }
    },

    renderer: {
      apiVersion: 2,
      render: function (oRm, oControl) {
        var oSec = Sections.list.filter(function (s) { return s.id === oControl.getSection(); })[0];
        if (!oSec) { return; }

        var ctx = context(oSec, oControl.getRows());

        oRm.openStart("div", oControl).class("misCharts");
        oRm.openEnd();

        if (!ctx.hasData) {
          el(oRm, "misNote", "No data to show yet. Enter the inputs and press Run.");
        }

        /* row 1: cards (left) + column chart (right) */
        open(oRm, "misRow misTopRow");
        cardBlock(oRm, ctx);
        barBox(oRm, ctx);
        close(oRm);

        /* row 2: donut + period + achievement (only what the section has) */
        open(oRm, "misRow");
        donutBox(oRm, ctx);
        periodBox(oRm, ctx);
        meterBox(oRm, ctx);
        close(oRm);

        summary(oRm, ctx);
        oRm.close("div");
      }
    }
  });
});