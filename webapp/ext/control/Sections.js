/* All nine sections are described here: inputs, columns, rows and charts */
sap.ui.define([], function () {
  "use strict";

  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function pad(n) { return n < 10 ? "0" + n : String(n); }
  function fmt(y, m, d) { return pad(d) + "-" + MONTHS[m - 1] + "-" + pad(y % 100); }

  /* header dates from yyyy-MM-dd; financial year starts 1-Apr */
  function periods(sDate) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(sDate || "");
    if (!m) { return {}; }
    var y = +m[1], mon = +m[2], d = +m[3];
    var fy = mon >= 4 ? y : y - 1;
    var lyDay = Math.min(d, new Date(y - 1, mon, 0).getDate());
    var sTo = fmt(y, mon, d);
    return {
      key: sTo,
      ftm: fmt(y, mon, 1) + " to " + sTo,
      ytd: fmt(fy, 4, 1) + " to " + sTo,
      ly: fmt(fy - 1, 4, 1) + " to " + fmt(y - 1, mon, lyDay),
      cy: fmt(fy, 4, 1) + " to " + fmt(fy + 1, 3, 31)
    };
  }

  /* g(title, period, colour, columns) */
  function g(sTitle, sPeriod, sColor, aSubs) {
    return { title: sTitle, period: sPeriod, color: sColor, subs: aSubs.map(function (a) { return { label: a[0], field: a[1], pct: a[0] === "%" }; }) };
  }
  function vp(sTitle, sPeriod, sColor, sPrefix) { return g(sTitle, sPeriod, sColor, [["Value", sPrefix + "Value"], ["%", sPrefix + "Pct"]]); }
  function qv(sTitle, sPeriod, sColor, sPrefix) { return g(sTitle, sPeriod, sColor, [["QTY", sPrefix + "Qty"], ["VALUE", sPrefix + "Value"]]); }

  /* row(srNo, particulars, symbol, isTotal) */
  function row(sSr, sName, sIcon, bTotal) { return { SrNo: sSr, Particulars: sName, icon: sIcon || "", total: !!bTotal }; }

  function days(oRow) { oRow.unit = "Days"; return oRow; }

  var REC_PAY_GROUPS = [
    g("KEY DATE", "key", "key", [["ACTUAL", "KeyDateActual"]]),
    g("FTM", "ftm", "ftm", [["AOP", "FtmAop"], ["ACTUAL", "FtmActual"]]),
    g("YTD", "ytd", "ytd", [["AOP", "YtdAop"], ["ACTUAL", "YtdActual"]]),
    g("LY", "ly", "ly", [["AOP", "LyAop"], ["ACTUAL", "LyActual"]])
  ];

  var STOCK_GROUPS = [
    qv("KEY DATE", "key", "key", "Key"),
    qv("FTM-AOP", "ftm", "ftm", "AopFtm"),
    qv("FTM-ACTUAL", "ftm", "ftm", "ActFtm"),
    qv("YTD-AOP", "ytd", "ytd", "AopYtd"),
    qv("YTD-ACTUAL", "ytd", "ytd", "ActYtd")
  ];
  var SALES_GROUPS = STOCK_GROUPS.concat([qv("AOP CY", "cy", "ly", "AopCy")]);
  var INV_GROUPS = STOCK_GROUPS.concat([
    qv("CY-AOP", "cy", "ly", "AopCy"), qv("CY-ACTUAL", "ytd", "ly", "ActCy"),
    qv("LY-AOP", "ly", "ly", "AopLy"), qv("LY-ACTUAL", "ly", "ly", "ActLy")
  ]);

  var AMOUNT_GROUPS = [
    g("KEY DATE", "key", "key", [["Amount", "KeyAmount"]]),
    g("FTM", "ftm", "ftm", [["Amount", "FtmAmount"]]),
    g("YTD", "ytd", "ytd", [["Amount", "YtdAmount"]])
  ];

  function recPayChart(sA, sB, sTitle) {
    return {
      cards: [["Key Date", "T", "KeyDateActual"], ["FTM", "T", "FtmActual"], ["YTD", "T", "YtdActual"], ["Last Year", "T", "LyActual"]],
      bar: { title: sTitle + " by type, YTD", s1: ["AOP", "YtdAop"], s2: ["Actual", "YtdActual"], rows: [sA, sB], meter: true },
      donut: { title: "YTD mix", field: "YtdActual", rows: [sA, sB] },
      periods: { title: "Total by period", row: "T", fields: [["Key Date", "KeyDateActual"], ["FTM", "FtmActual"], ["YTD", "YtdActual"], ["LY", "LyActual"]] }
    };
  }

  function stockChart(aRows, sTotal, sTitle) {
    return {
      cards: [["Key Date value", sTotal, "KeyValue"], ["FTM value", sTotal, "ActFtmValue"], ["YTD value", sTotal, "ActYtdValue"], ["YTD quantity", sTotal, "ActYtdQty"]],
      bar: { title: sTitle + " value, YTD", s1: ["AOP", "AopYtdValue"], s2: ["Actual", "ActYtdValue"], rows: aRows, meter: true },
      donut: { title: "YTD value mix", field: "ActYtdValue", rows: aRows },
      periods: { title: "Total value by period", row: sTotal, fields: [["Key Date", "KeyValue"], ["FTM", "ActFtmValue"], ["YTD", "ActYtdValue"]] }
    };
  }

  function partyChart(sClose, sFirst, sSecond, sTitle) {
    return {
      cards: [[sClose.label + " (Key Date)", sClose.sr, "KeyAmount"], [sClose.label + " (YTD)", sClose.sr, "YtdAmount"], [sFirst.label + " (YTD)", sFirst.sr, "YtdAmount"], [sSecond.label + " (YTD)", sSecond.sr, "YtdAmount"]],
      bar: { title: sTitle, s1: ["FTM", "FtmAmount"], s2: ["YTD", "YtdAmount"], rows: [sFirst.sr, sSecond.sr, sClose.sr] },
      donut: { title: sFirst.label + " vs " + sSecond.label + " (YTD)", field: "YtdAmount", rows: [sFirst.sr, sSecond.sr] },
      periods: { title: sClose.label + " by period", row: sClose.sr, fields: [["Key Date", "KeyAmount"], ["FTM", "FtmAmount"], ["YTD", "YtdAmount"]] }
    };
  }

  var SECTIONS = [
    {
      id: "kpi", name: "Financial KPI", symbol: "📊", color: "#2a5fb4",
      inputs: ["company", "keyDate"],
      service: { entity: "/KpiMis", dateField: "KeyDate", extraSelect: "SortNo" },
      groups: [
        vp("KEY DATE", "key", "key", "Key"), vp("AOP FTM", "ftm", "ftm", "AopFtm"), vp("ACTUAL FTM", "ftm", "ftm", "ActFtm"),
        vp("AOP YTD", "ytd", "ytd", "AopYtd"), vp("ACTUAL YTD", "ytd", "ytd", "ActYtd"), vp("AOP CY", "cy", "ly", "AopCy"), vp("ACTUAL LY", "ly", "ly", "Ly")
      ],
      rows: [
        row("1a", "Revenue PVC Film", "🎞️"), row("1b", "Revenue Fabric", "🧵"), row("1", "Total Revenue", "💰", true),
        row("2a", "RMC PVC Film", "🎞️"), row("2b", "RMC Fabric", "🧵"), row("2c", "RMC Common", "📦"), row("2", "Total RMC", "🧱", true),
        row("3", "Contribution", "🤝", true), row("4", "Factory Overhead", "🏭"), row("5", "Admin. Overhead", "🏢"), row("6", "Gross Margin", "📊", true),
        row("7", "Selling & Distribution Overhead", "🚚"), row("8A", "Non-Operational Income", "📥"), row("8B", "Non-Operational Expenses", "📤"),
        row("9", "EBITDA", "💹", true), row("10", "Interest", "🏦"), row("11", "Depreciation", "📉"), row("12", "PBT", "🏆", true)
      ],
      chart: {
        cards: [["Total Revenue (YTD)", "1", "ActYtdValue"], ["Contribution (YTD)", "3", "ActYtdValue"], ["EBITDA (YTD)", "9", "ActYtdValue"], ["PBT (YTD)", "12", "ActYtdValue"]],
        bar: { title: "AOP vs Actual, YTD", s1: ["AOP", "AopYtdValue"], s2: ["Actual", "ActYtdValue"], rows: ["1", "2", "3", "9", "12"], meter: true },
        donut: { title: "Cost split, YTD", field: "ActYtdValue", rows: ["2", "4", "5", "7", "10"] },
        periods: { title: "Total Revenue by period", row: "1", fields: [["Key Date", "KeyValue"], ["FTM", "ActFtmValue"], ["YTD", "ActYtdValue"], ["LY", "LyValue"]] }
      }
    },
    {
      id: "rec", name: "Receivables (Customer)", symbol: "💰", color: "#1f7a4e",
      inputs: ["company", "postingDate", "profit", "customer"], info: "0L | RV | D",
      service: { entity: "/RecMis", dateField: "PostingDate", partner: ["customer", "Customer"], extraSelect: "Particulars,Unit" },
      groups: REC_PAY_GROUPS,
      rows: [row("1a", "External Receivables", "🤝"), row("1b", "Inter Company Receivables", "🏢")],
      total: row("T", "Total Receivables", "", true),
      chart: recPayChart("1a", "1b", "Receivables")
    },
    {
      id: "pay", name: "Payables (Supplier)", symbol: "💸", color: "#b0443a",
      inputs: ["company", "postingDate", "profit", "supplier"], info: "0L | RE | K",
      service: { entity: "/PayMis", dateField: "PostingDate", partner: ["supplier", "Supplier"], extraSelect: "Particulars,Unit" },
      groups: REC_PAY_GROUPS,
      rows: [row("2a", "External Payables", "🚚"), row("2b", "Inter Company Payables", "🏢")],
      total: row("T", "Total Payables", "", true),
      chart: recPayChart("2a", "2b", "Payables")
    },
    {
      id: "sales", name: "Sales", symbol: "📈", color: "#a8590d",
      inputs: ["company", "keyDate", "profit", "plant"],
      service: { entity: "/SalesMis", dateField: "KeyDate", extraSelect: "Particulars,Unit" },
      groups: SALES_GROUPS,
      rows: [row("1", "Sales Fabric", "🧵"), row("2", "Sales PVC", "🎞️"), row("3", "Sales Polyfill", "☁️"), row("4", "Others", "📦")],
      total: row("T", "Total Sales", "", true),
      chart: stockChart(["1", "2", "3", "4"], "T", "Sales")
    },
    {
      id: "prod", name: "Production", symbol: "🏭", color: "#6a4bb8",
      inputs: ["company", "keyDate", "profit", "plant"],
      service: { entity: "/ProdMis", dateField: "KeyDate", extraSelect: "Particulars,Unit" },
      groups: SALES_GROUPS,
      rows: [row("1", "Prod Fabric", "🧵"), row("2", "Prod PVC", "🎞️"), row("3", "Prod Polyfill", "☁️")],
      total: row("T", "Total Production", "", true),
      chart: stockChart(["1", "2", "3"], "T", "Production")
    },
    {
      id: "asset", name: "Current Asset Position", symbol: "🏦", color: "#17788a",
      inputs: ["company", "keyDate"],
      groups: [g("KEY DATE", "key", "key", [["Amount", "KeyAmount"]])],
      rows: [row("1", "Bank CC A/c", "🏦"), row("2", "Bank TL", "💳"), row("3", "Fixed Deposit", "🔒")],
      chart: {
        cards: [["Bank CC A/c", "1", "KeyAmount"], ["Bank TL", "2", "KeyAmount"], ["Fixed Deposit", "3", "KeyAmount"]],
        bar: { title: "Position on Key Date", s2: ["Key Date", "KeyAmount"], rows: ["1", "2", "3"] },
        donut: { title: "Position split", field: "KeyAmount", rows: ["1", "2", "3"] }
      }
    },
    {
      id: "inv", name: "Inventory Position", symbol: "📦", color: "#7a5f12",
      inputs: ["company", "keyDate", "plant"],
      groups: INV_GROUPS,
      rows: [row("12a", "Greige Fabric", "🧵"), row("12b", "Dyed Fabric", "🎨"), row("12c", "Chemicals, Consumables & Stores", "🧪"),
        row("12d", "WIP", "⚙️"), row("12e", "FG PVC Film", "🎞️"), row("12f", "FG Fabric", "👕")],
      total: row("T", "Total Inventory", "", true),
      chart: stockChart(["12a", "12b", "12c", "12d", "12e", "12f"], "T", "Inventory")
    },
    {
      id: "debt", name: "Debtors Position", symbol: "📥", color: "#a5315f",
      inputs: ["company", "keyDate", "customer"],
      groups: AMOUNT_GROUPS,
      rows: [row("1", "Opening Debtors", "📂"), row("2", "Credit Sales", "🧾"), row("3", "DN/CN", "🔁"), row("4", "Collection", "💵"),
        row("5", "Closing Debtors", "", true), row("6", "Inter Company Debtors", "🏢"), days(row("7", "No of Debtor Days", "⏳"))],
      chart: partyChart({ sr: "5", label: "Closing Debtors" }, { sr: "2", label: "Credit Sales" }, { sr: "4", label: "Collection" }, "Debtors movement")
    },
    {
      id: "cred", name: "Creditors Position", symbol: "📤", color: "#4e3596",
      inputs: ["company", "keyDate", "supplier"],
      groups: AMOUNT_GROUPS,
      rows: [row("1", "Opening Creditors", "📂"), row("2", "Credit Purchase", "🛒"), row("3", "DN/CN", "🔁"), row("4", "Payments", "💵"),
        row("5", "Closing Creditors", "", true), row("6", "Inter Company Creditors", "🏢"), days(row("7", "No of Creditor Days", "⏳"))],
      chart: partyChart({ sr: "5", label: "Closing Creditors" }, { sr: "2", label: "Credit Purchase" }, { sr: "4", label: "Payments" }, "Creditors movement")
    }
  ];

  function fields(oSec) {
    return oSec.groups.reduce(function (a, oGrp) {
      return a.concat(oGrp.subs.map(function (s) { return s.field; }));
    }, []);
  }

  /* configured rows + service data (matched by SrNo) + calculated total row */
  function buildRows(oSec, aData) {
    var aFields = fields(oSec);
    var mData = {};
    (aData || []).forEach(function (o) { mData[String(o.SrNo).trim()] = o; });

    var aRows = oSec.rows.map(function (oDef) {
      var oRow = { SrNo: oDef.SrNo, Particulars: oDef.Particulars, icon: oDef.icon, total: oDef.total, unit: oDef.unit };
      aFields.forEach(function (f) { oRow[f] = Number((mData[oDef.SrNo] || {})[f] || 0); });
      return oRow;
    });

    if (oSec.total) {
      var oTotal = { SrNo: oSec.total.SrNo, Particulars: oSec.total.Particulars, icon: "", total: true };
      aFields.forEach(function (f) {
        oTotal[f] = aRows.reduce(function (n, r) { return n + r[f]; }, 0);
      });
      aRows.push(oTotal);
    }
    return aRows;
  }

  return { list: SECTIONS, periods: periods, fields: fields, buildRows: buildRows };
});