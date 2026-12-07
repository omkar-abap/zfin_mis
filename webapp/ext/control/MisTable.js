/* Report table used by all nine sections */
sap.ui.define([
  "sap/ui/core/Control",
  "sap/ui/core/Locale",
  "sap/ui/core/format/NumberFormat",
  "./Sections"
], function (Control, Locale, NumberFormat, Sections) {
  "use strict";

  var oEn = new Locale("en-US");
  var oAmount = NumberFormat.getFloatInstance({ minFractionDigits: 2, maxFractionDigits: 2, groupingEnabled: true }, oEn);
  var oPct = NumberFormat.getFloatInstance({ minFractionDigits: 1, maxFractionDigits: 1 }, oEn);

  /* [header, sub header, body] */
  var COLORS = {
    key: ["#cbdff5", "#e0ecf9", "#f3f8fd"],
    ftm: ["#c4e4d3", "#dbefe4", "#f1f9f5"],
    ytd: ["#fad8b2", "#fce8d1", "#fef6ed"],
    ly: ["#d1d3f1", "#e3e4f7", "#f4f4fc"]
  };

  function cell(oRm, sText, mStyle, sTitle) {
    oRm.openStart("div");
    if (sTitle) { oRm.attr("title", sTitle); }
    Object.keys(mStyle).forEach(function (k) { oRm.style(k, mStyle[k]); });
    oRm.openEnd();
    oRm.text(sText);
    oRm.close("div");
  }

  function grid(oRm, sCols) {
    oRm.openStart("div");
    oRm.style("display", "grid").style("grid-template-columns", sCols).style("column-gap", "1px");
  }

  return Control.extend("zfinmis.ext.control.MisTable", {
    metadata: {
      properties: {
        section: { type: "string", defaultValue: "" },
        rows: { type: "object", defaultValue: null },
        keyDate: { type: "string", defaultValue: "" }   // yyyy-MM-dd
      }
    },

    renderer: {
      apiVersion: 2,
      render: function (oRm, oControl) {
        var oSec = Sections.list.filter(function (s) { return s.id === oControl.getSection(); })[0];
        if (!oSec) { return; }

        var aRows = oControl.getRows() || [];
        var mDates = Sections.periods(oControl.getKeyDate());
        var iCols = Sections.fields(oSec).length;
        var sCols = "minmax(0,64px) minmax(0," + (iCols <= 3 ? "2fr" : "2.8fr") + ") minmax(0,84px) repeat(" + iCols + ", minmax(0," + (iCols === 1 ? "3fr" : "1fr") + "))";
        var sFont = iCols > 14 ? "11.5px" : iCols > 12 ? "13px" : "14px";

        oRm.openStart("div", oControl).class("misWrap");
        oRm.style("font-size", sFont);
        oRm.style("border-color", oSec.color + "40");   // slim light border in section colour
        oRm.openEnd();

        /* header: first three columns cover both header rows */
        grid(oRm, sCols);
        oRm.style("row-gap", "1px").style("background", "#ffffff");
        oRm.openEnd();
        ["Sr. No", "Particulars", "UoM"].forEach(function (sText) {
          cell(oRm, sText, { "grid-row": "span 2", "display": "flex", "align-items": "center", "justify-content": "center", "background": "#efe9db", "font-weight": "700", "padding": "8px 4px" });
        });
        oSec.groups.forEach(function (oGrp) {
          oRm.openStart("div");
          oRm.style("grid-column", "span " + oGrp.subs.length).style("background", COLORS[oGrp.color][0]);
          oRm.style("text-align", "center").style("font-weight", "700").style("padding", "8px 4px");
          oRm.openEnd();
          oRm.text(oGrp.title);
          if (mDates[oGrp.period]) {
            cell(oRm, mDates[oGrp.period], { "border-top": "2px solid #ffffff", "margin-top": "4px", "padding-top": "4px", "font-size": "0.85em" });
          }
          oRm.close("div");
        });
        oSec.groups.forEach(function (oGrp) {
          oGrp.subs.forEach(function (oSub) {
            cell(oRm, oSub.label, { "background": COLORS[oGrp.color][1], "text-align": "center", "font-weight": "700", "padding": "8px 2px", "font-size": "0.9em" });
          });
        });
        oRm.close("div");

        /* body */
        aRows.forEach(function (oRow) {
          var style = function (sBg, sAlign) {
            return {
              "background": oRow.total ? "#f9edc4" : sBg, "text-align": sAlign, "padding": "9px 6px",
              "white-space": "nowrap", "overflow": "hidden", "text-overflow": "ellipsis",
              "font-weight": oRow.total ? "700" : "400"
            };
          };
          grid(oRm, sCols);
          /* thin line tinted with the section colour; a little stronger around total rows */
          oRm.style("border-top", "1px solid " + oSec.color + (oRow.total ? "55" : "26"));
          if (oRow.total) { oRm.style("border-bottom", "1px solid " + oSec.color + "55"); }
          oRm.openEnd();
          var sSr = oRow.SrNo === "T" ? "Σ" : oRow.SrNo;
          cell(oRm, sSr + (oRow.icon ? " " + oRow.icon : ""), style("#ffffff", "center"));
          cell(oRm, oRow.Particulars, style("#ffffff", "left"), oRow.Particulars);
          cell(oRm, oRow.unit || "Rs.in Lacs", style("#ffffff", "center"));
          oSec.groups.forEach(function (oGrp) {
            oGrp.subs.forEach(function (oSub) {
              var sValue = oSub.pct ? oPct.format(oRow[oSub.field] || 0) + "%" : oAmount.format(oRow[oSub.field] || 0);
              cell(oRm, sValue, style(COLORS[oGrp.color][2], iCols === 1 ? "center" : "right"), sValue);
            });
          });
          oRm.close("div");
        });

        oRm.close("div");
      }
    }
  });
});