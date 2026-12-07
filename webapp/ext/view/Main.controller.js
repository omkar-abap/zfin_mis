sap.ui.define([
  "sap/fe/core/PageController",
  "sap/ui/model/Filter",
  "sap/ui/model/FilterOperator",
  "sap/ui/core/format/DateFormat",
  "sap/ui/core/Locale",
  "sap/m/MessageToast",
  "sap/m/MessageBox",
  "sap/m/SelectDialog",
  "sap/m/StandardListItem",
  "sap/m/VBox",
  "sap/m/HBox",
  "sap/m/FlexItemData",
  "sap/m/Panel",
  "sap/m/Label",
  "sap/m/Input",
  "sap/m/DatePicker",
  "sap/m/Button",
  "sap/m/BusyIndicator",
  "sap/m/CheckBox",
  "sap/m/Title",
  "sap/m/Text",
  "../control/Sections",
  "../control/MisTable",
  "../control/MisChart"
], function (PageController, Filter, FilterOperator, DateFormat, Locale, MessageToast, MessageBox, SelectDialog, StandardListItem,
  VBox, HBox, FlexItemData, Panel, Label, Input, DatePicker, Button, BusyIndicator, CheckBox, Title, Text,
  Sections, MisTable, MisChart) {
  "use strict";

  var REFRESH_MS = 10000;          // automatic refresh every 10 seconds
  var DEFAULT_COMPANY = "1000";    // default Company Code (field stays editable)

  var VIEWS = [
    { id: "rep", title: "Reports" },
    { id: "gra", title: "Graphical Representation" }
  ];

  var INPUTS = {
    company: { label: "Company Code", required: true, vh: "CompanyCode", max: 4 },
    keyDate: { label: "Key Date", required: true, date: true },
    postingDate: { label: "Posting Date", required: true, date: true },
    profit: { label: "Profit Center", vh: "ProfitCenter", max: 10 },
    customer: { label: "Customer", vh: "Customer", max: 10 },
    supplier: { label: "Supplier", vh: "Vendor", max: 10 },
    plant: { label: "Plant", vh: "Plant", max: 4 }
  };

  /* [header, sub header, body] - same as the report table on screen */
  var REPORT_COLORS = {
    key: ["#cbdff5", "#e0ecf9", "#f3f8fd"],
    ftm: ["#c4e4d3", "#dbefe4", "#f1f9f5"],
    ytd: ["#fad8b2", "#fce8d1", "#fef6ed"],
    ly: ["#d1d3f1", "#e3e4f7", "#f4f4fc"]
  };

  var VALUE_HELPS = {
    CompanyCode: { title: "Select Company Code", entitySet: "/CompanyCodeVH", keyField: "CompanyCode", descField: "CompanyCodeName" },
    ProfitCenter: { title: "Select Profit Center", entitySet: "/ProfitCenterVH", keyField: "ProfitCenter", descField: "ProfitCenterName" },
    Customer: { title: "Select Customer", entitySet: "/CustomerVH", keyField: "Customer", descField: "CustomerName" },
    Vendor: { title: "Select Supplier", entitySet: "/VendorVH", keyField: "Supplier", descField: "SupplierName" },
    Plant: { title: "Select Plant", entitySet: "/PlantVH", keyField: "Plant", descField: "PlantName" }
  };

  var oStampFormat = DateFormat.getDateTimeInstance({ pattern: "dd MMM yyyy, h:mm a" }, new Locale("en"));
  var oDayFormat = DateFormat.getDateInstance({ pattern: "yyyy-MM-dd" });

  return PageController.extend("zfinmis.ext.view.Main", {

    onInit: function () {
      PageController.prototype.onInit.apply(this, arguments);

      this._mVhDialogs = {};
      this._mVhBase = {};
      this._mPanels = { rep: {}, gra: {} };
      this._mChecks = { rep: {}, gra: {} };
      this._mNav = {};
      this._mContent = {};
      this._mHead = {};
      this._aStates = [];                           // every section panel of both views
      this._mActive = { rep: true, gra: false };    // Reports and Graphical can both be switched on
      this._iBusy = 0;
      this._bError = false;
      this._sError = "";

      var oRoot = this.byId("misRoot");
      oRoot.setHeight("100%");
      this._oSide = this._createMenu();
      oRoot.addItem(this._oSide);

      var oMain = new VBox({
        renderType: "Bare",
        height: "100%",
        layoutData: new FlexItemData({ growFactor: 1, shrinkFactor: 1, minWidth: "0px" })
      }).addStyleClass("misMain");
      oMain.addItem(this._createTopBar());

      VIEWS.forEach(function (oView) {
        var oBox = new VBox({ renderType: "Bare" });
        var oHead = new Title({ text: oView.title, level: "H3", visible: false }).addStyleClass("misViewTitle");
        this._mHead[oView.id] = oHead;
        oBox.addItem(oHead);
        Sections.list.forEach(function (oSec) {
          var oPanel = this._createPanel(oView.id, oSec);
          this._mPanels[oView.id][oSec.id] = oPanel;
          oBox.addItem(oPanel);
        }, this);
        this._mContent[oView.id] = oBox;
        oMain.addItem(oBox);
      }, this);

      oRoot.addItem(oMain);

      VIEWS.forEach(function (oView) { this._setViewActive(oView.id, this._mActive[oView.id]); }, this);
      this._setStatus("ok");
      this._stamp();

      this._applyDefaults();                        // system date + default Company Code, then first load

      this._iTimer = setInterval(function () {
        if (!document.hidden && !this._iBusy) { this._refreshAll(false); }
      }.bind(this), REFRESH_MS);
    },

    onExit: function () {
      if (this._iTimer) { clearInterval(this._iTimer); this._iTimer = null; }
      if (PageController.prototype.onExit) { PageController.prototype.onExit.apply(this, arguments); }
    },

    /* =========================================================
- TOP BAR (title + status + last updated + Refresh)
- ========================================================= */
    _createTopBar: function () {
      this._oTitle = new Title({ level: "H2" });
      this._oStatus = new Text({ text: "Operational" }).addStyleClass("misStatus misStatusOk");
      this._oUpdated = new Text({ text: "" }).addStyleClass("misUpdated");
      this._oErrText = new Text({ text: "", visible: false, maxLines: 1 }).addStyleClass("misErrText");
      this._oRefreshBtn = new Button({
        text: "Refresh",
        tooltip: "Refresh now (data also refreshes automatically every 10 seconds)",
        press: function () { this._refreshAll(true); }.bind(this)
      }).addStyleClass("misRefresh");
      this._oSpinner = new BusyIndicator({ size: "1.25rem", visible: false }).addStyleClass("misSpinner");

      return new HBox({
        alignItems: "Center", justifyContent: "SpaceBetween", wrap: "Wrap",
        items: [
          new HBox({
            alignItems: "Center",
            items: [
              new Button({ icon: "sap-icon://menu2", tooltip: "Show or hide menu", press: function () { this._oSide.setVisible(!this._oSide.getVisible()); }.bind(this) }).addStyleClass("sapUiSmallMarginEnd"),
              this._oTitle
            ]
          }),
          new HBox({ alignItems: "Center", items: [this._oErrText, this._oStatus, this._oUpdated, this._oRefreshBtn, this._oSpinner] })
        ]
      }).addStyleClass("misTop");
    },

    _setStatus: function (sState, sTip) {
      var bBusy = sState === "busy";
      var bErr = sState === "error";
      this._oStatus.setText(bBusy ? "Refreshing" : bErr ? "Error" : "Operational");
      this._oStatus.toggleStyleClass("misStatusOk", !bErr);
      this._oStatus.toggleStyleClass("misStatusBusy", bBusy);
      this._oStatus.toggleStyleClass("misStatusErr", bErr);
      this._oStatus.setTooltip(sTip || "");
      this._oErrText.setVisible(bErr && !!sTip);
      this._oErrText.setText(bErr && sTip ? sTip : "");
      this._oErrText.setTooltip(sTip || "");
      this._oRefreshBtn.setVisible(!bBusy);
      this._oSpinner.setVisible(bBusy);
    },

    _stamp: function () {
      this._oUpdated.setText("Last updated: " + oStampFormat.format(new Date()));
    },

    _beginBusy: function () {
      this._iBusy += 1;
      this._setStatus("busy");
    },

    _endBusy: function (aFail, iOk) {
      this._iBusy = Math.max(0, this._iBusy - 1);
      if (aFail.length) {
        this._bError = true;
        this._sError = aFail[0];
      } else {
        this._bError = false;
        this._sError = "";
      }
      if (!aFail.length || iOk) { this._stamp(); }
      if (!this._iBusy) { this._setStatus(this._bError ? "error" : "ok", this._sError); }
    },

    /* =========================================================
- LEFT MENU
- ========================================================= */
    _createMenu: function () {
      var oSide = new VBox({
        renderType: "Bare",
        layoutData: new FlexItemData({ growFactor: 0, shrinkFactor: 0, minWidth: "15.5rem" })
      }).addStyleClass("misSide");
      oSide.addItem(new Text({ text: "MIS" }).addStyleClass("misBrand"));
      oSide.addItem(new Text({ text: "Management Information System" }).addStyleClass("misBrandSub"));

      VIEWS.forEach(function (oView) {
        this._mNav[oView.id] = new Button({
          text: oView.title, width: "100%",
          tooltip: "Show or hide " + oView.title,
          press: this._toggleView.bind(this, oView.id)
        }).addStyleClass("misNav");
        oSide.addItem(this._mNav[oView.id]);

        oSide.addItem(new HBox({
          items: [
            new Button({ text: "Select all", press: this._selectAll.bind(this, oView.id, true) }).addStyleClass("misMini"),
            new Button({ text: "Clear", press: this._selectAll.bind(this, oView.id, false) }).addStyleClass("misMini")
          ]
        }));

        Sections.list.forEach(function (oSec) {
          var oCheck = new CheckBox({
            text: oSec.symbol + "  " + oSec.name,
            selected: true,                     // all selected at start
            select: function (oEvent) {
              var bSelected = oEvent.getParameter("selected");
              this._mPanels[oView.id][oSec.id].setVisible(bSelected);
              if (bSelected) {
                if (!this._mActive[oView.id]) { this._setViewActive(oView.id, true); }
                this._refreshAll(false);
              }
            }.bind(this)
          }).addStyleClass("misCheck");
          this._mChecks[oView.id][oSec.id] = oCheck;
          oSide.addItem(oCheck);
        }, this);
      }, this);

      return oSide;
    },

    /* Reports and Graphical Representation are independent switches: one, the other, or both */
    _setViewActive: function (sView, bActive) {
      this._mActive[sView] = bActive;
      this._mContent[sView].setVisible(bActive);
      this._mNav[sView].toggleStyleClass("misNavActive", bActive);

      var aOn = VIEWS.filter(function (oView) { return this._mActive[oView.id]; }, this);
      this._oTitle.setText(aOn.length ? aOn.map(function (oView) { return oView.title; }).join(" & ") : "Select Reports or Graphical Representation");
      VIEWS.forEach(function (oView) { this._mHead[oView.id].setVisible(aOn.length > 1); }, this);
    },

    _toggleView: function (sView) {
      this._setViewActive(sView, !this._mActive[sView]);
      if (this._mActive[sView]) { this._refreshAll(false); }
    },

    _selectAll: function (sView, bSelected) {
      Sections.list.forEach(function (oSec) {
        this._mChecks[sView][oSec.id].setSelected(bSelected);
        this._mPanels[sView][oSec.id].setVisible(bSelected);
      }, this);
      if (bSelected) {
        this._setViewActive(sView, true);
        this._refreshAll(false);
      }
    },

    /* =========================================================
- ONE SECTION PANEL (own inputs, Run, Export, table / charts)
- ========================================================= */
    _createPanel: function (sView, oSec) {
      var oState = { sec: oSec, view: sView, inputs: {}, rows: Sections.buildRows(oSec), dateDefault: true };
      this._aStates.push(oState);

      var oResult = sView === "rep"
        ? new MisTable({ section: oSec.id, rows: oState.rows })
        : new MisChart({ section: oSec.id, rows: oState.rows });
      oState.result = oResult;

      var oFields = new HBox({ wrap: "Wrap", alignItems: "End" });
      oSec.inputs.forEach(function (sKey) {
        var oDef = INPUTS[sKey];
        var oControl;
        if (oDef.date) {
          oControl = new DatePicker({
            width: "13rem", valueFormat: "yyyy-MM-dd", displayFormat: "dd-MMM-yyyy",
            change: function () {
              oState.dateDefault = false;           // user chose a date: stop following the system date
              if (sView === "rep") { oResult.setKeyDate(oControl.getValue()); }
            }
          });
        } else {
          oControl = new Input({ width: "13rem", maxLength: oDef.max, showValueHelp: !!oDef.vh });
          if (oDef.vh) {
            oControl.setValueHelpIconSrc("sap-icon://search");
            oControl.attachValueHelpRequest(this._onValueHelp.bind(this, oDef.vh, oState));
          }
        }
        if (oDef.required) { oControl.addStyleClass("misGrey"); }
        oState.inputs[sKey] = oControl;
        oFields.addItem(new VBox({
          items: [new Label({ text: oDef.label, required: !!oDef.required, labelFor: oControl }), oControl]
        }).addStyleClass("misFilterField"));
      }, this);

      if (oSec.info) {
        oFields.addItem(new Text({ text: oSec.info }).addStyleClass("misInfo sapUiTinyMarginBottom"));
      }

      var oPanel = new Panel({
        headerText: oSec.symbol + "  " + oSec.name,
        expandable: true, expanded: true, width: "auto"
      }).addStyleClass("misPanel sapUiResponsiveMargin");
      oState.panel = oPanel;

      /* section colour for the slim panel border (used by .misPanel in CSS) */
      oPanel.addEventDelegate({
        onAfterRendering: function () {
          var oDom = oPanel.getDomRef();
          if (oDom) { oDom.style.setProperty("--misC", oSec.color); }
        }
      });

      var oActions = new HBox({
        items: [
          new Button({ text: "Run", type: "Emphasized", press: function () { this._run(oState, oPanel); }.bind(this) }).addStyleClass("misRun sapUiTinyMarginEnd"),
          new Button({
            text: "Export",
            icon: "sap-icon://excel-attachment",
            tooltip: "Download as Excel",
            press: function () {
              if (sView === "gra") { this._exportChart(oState); } else { this._export(oState); }
            }.bind(this)
          }).addStyleClass("misExport")
        ]
      }).addStyleClass("misFilterField");

      oPanel.addContent(new HBox({ wrap: "Wrap", justifyContent: "SpaceBetween", alignItems: "End", items: [oFields, oActions] }).addStyleClass("misFilterRow"));
      oPanel.addContent(oResult);
      return oPanel;
    },

    /* =========================================================
- DEFAULTS: system date + default Company Code (both stay editable)
- ========================================================= */
    _today: function () {
      return oDayFormat.format(new Date());
    },

    _setDates: function (oState, sDay) {
      ["keyDate", "postingDate"].forEach(function (sKey) {
        if (oState.inputs[sKey] && oState.inputs[sKey].getValue() !== sDay) { oState.inputs[sKey].setValue(sDay); }
      });
      if (oState.result.setKeyDate) { oState.result.setKeyDate(sDay); }
    },

    _applyDefaults: function () {
      var sDay = this._today();
      this._aStates.forEach(function (oState) {
        this._setDates(oState, sDay);
        if (oState.inputs.company && !oState.inputs.company.getValue()) { oState.inputs.company.setValue(DEFAULT_COMPANY); }
      }, this);

      /* first load as soon as the data model is attached to the view */
      var fnStart = function (iTry) {
        if (this._getModel()) {
          this._refreshAll(false);
          [4000, 10000].forEach(function (iDelay) {
            setTimeout(function () { if (!this._iBusy) { this._refreshAll(false); } }.bind(this), iDelay);
          }, this);
        } else if (iTry < 40) {
          setTimeout(fnStart.bind(this, iTry + 1), 500);
        }
      }.bind(this);
      fnStart(0);
    },

    _getModel: function () {
      var oView = this.getView();
      var oModel = oView && oView.getModel();
      if (!oModel && this.getOwnerComponent) {
        var oComponent = this.getOwnerComponent();
        oModel = oComponent && oComponent.getModel();
      }
      return oModel;
    },

    /* =========================================================
- DATA
- ========================================================= */
    _value: function (oState, sKey) {
      return oState.inputs[sKey] ? oState.inputs[sKey].getValue().trim() : "";
    },

    _missing: function (oState) {
      return oState.sec.inputs.filter(function (k) { return INPUTS[k].required && !this._value(oState, k); }, this);
    },

    _isVisible: function (oState) {
      return !!this._mActive[oState.view] && oState.panel.getVisible();
    },

    _isReady: function (oState) {
      return !!oState.sec.service && !this._missing(oState).length;
    },

    /* manual Run button */
    _run: function (oState, oPanel) {
      var oSec = oState.sec;
      var aMissing = this._missing(oState);
      if (aMissing.length) {
        MessageBox.warning("Please enter " + aMissing.map(function (k) { return INPUTS[k].label; }).join(" and ") + ".");
        return;
      }

      var sDate = this._value(oState, "keyDate") || this._value(oState, "postingDate");
      if (oState.result.setKeyDate) { oState.result.setKeyDate(sDate); }

      if (!oSec.service) {
        MessageToast.show("Data source for " + oSec.name + " is not connected yet.");
        return;
      }

      this._beginBusy();
      this._load(oState, oPanel, true).then(function (oRes) {
        if (!oRes.ok) {
          MessageBox.error(oRes.message);
        } else if (!oRes.count) {
          MessageToast.show("No data found.");
        }
        this._endBusy(oRes.ok ? [] : [oRes.message], oRes.ok ? 1 : 0);
      }.bind(this));
    },

    /* refresh every visible panel that has its required inputs (used by timer, Refresh button, menu) */
    _refreshAll: function (bManual) {
      var aVisible = this._aStates.filter(function (oState) { return this._isVisible(oState); }, this);
      return this._refreshStates(aVisible, bManual);
    },

    _refreshStates: function (aStates, bManual) {
      var sDay = this._today();
      aStates.forEach(function (oState) {
        if (oState.dateDefault) { this._setDates(oState, sDay); }   // date left on default follows the system date
      }, this);

      var aReady = aStates.filter(function (oState) { return this._isReady(oState); }, this);
      if (!aReady.length && bManual) { MessageToast.show("Nothing to refresh. Check Company Code and date."); }

      var iOk = 0;
      var aFail = [];
      this._beginBusy();
      var aWork = aReady.map(function (oState) {
        return this._load(oState, null, false).then(function (oRes) {
          if (oRes.ok) { iOk += 1; } else { aFail.push(oRes.message); }
        });
      }, this);
      aWork.push(new Promise(function (resolve) { setTimeout(resolve, 800); }));   // keep "Refreshing" visible

      return Promise.all(aWork).then(function () {
        this._endBusy(aFail, iOk);
      }.bind(this));
    },

    /* reads one section from the backend; resolves { ok, count, message } and never rejects */
    _load: function (oState, oPanel, bManual) {
      var oSec = oState.sec;
      var oService = oSec.service;
      var sDate = this._value(oState, "keyDate") || this._value(oState, "postingDate");
      var oModel = this._getModel();
      if (!oModel) { return Promise.resolve({ ok: false, count: 0, message: "Data model is not available yet." }); }

      if (oState.result.setKeyDate) { oState.result.setKeyDate(sDate); }

      var aFilters = [
        new Filter("CompanyCode", FilterOperator.EQ, this._value(oState, "company")),
        new Filter(oService.dateField, FilterOperator.EQ, sDate)
      ];
      if (this._value(oState, "profit")) {
        aFilters.push(new Filter("ProfitCenter", FilterOperator.EQ, this._value(oState, "profit")));
      }
      if (this._value(oState, "plant")) {
        aFilters.push(new Filter("Plant", FilterOperator.EQ, this._value(oState, "plant")));
      }
      if (oService.partner && this._value(oState, oService.partner[0])) {
        aFilters.push(new Filter(oService.partner[1], FilterOperator.EQ, this._value(oState, oService.partner[0])));
      }

      var sSelect = ["SrNo", oService.extraSelect].concat(Sections.fields(oSec)).join(",");
      var oList = oModel.bindList(oService.entity, null, null, aFilters, { $select: sSelect });

      var apply = function (aData) {
        oState.rows = Sections.buildRows(oSec, aData);
        oState.result.setRows(oState.rows);
      };

      if (oPanel) { oPanel.setBusy(true); }
      return oList.requestContexts(0, 100).then(function (aContexts) {
        apply(aContexts.map(function (c) { return c.getObject(); }));
        /* eslint-disable-next-line no-console */
        console.info("MIS: " + oSec.name + " (" + oState.view + ") loaded, rows: " + aContexts.length);
        return { ok: true, count: aContexts.length, message: "" };
      }).catch(function (oError) {
        /* eslint-disable-next-line no-console */
        console.error("MIS: " + oSec.name + " could not be read", oError);
        if (bManual) { apply([]); }                 // Run button: do not keep old figures; auto refresh keeps them and shows "Error"
        return { ok: false, count: 0, message: (oError && oError.message) || oSec.name + " could not be read." };
      }).then(function (oRes) {
        if (oPanel) { oPanel.setBusy(false); }
        return oRes;
      });
    },

    /* =========================================================
- REPORTS VIEW: EXCEL EXPORT
- ========================================================= */
    _export: function (oState) {
      var oSec = oState.sec;
      var mDates = Sections.periods(oState.result.getKeyDate());
      var esc = function (v) {
        return String(v === undefined || v === null ? "" : v).replace(/&/g, "&").replace(/</g, "<").replace(/>/g, ">");
      };
      var iCols = Sections.fields(oSec).length;

      var sHtml = '<tr><th colspan="' + (3 + iCols) + '" align="left" bgcolor="#efe9db" style="font-size:14pt">' +
        esc(oSec.symbol + "  " + oSec.name) + '</th></tr>';

      /* header row 1 */
      sHtml += '<tr><th rowspan="2" bgcolor="#efe9db">Sr. No</th><th rowspan="2" bgcolor="#efe9db">Particulars</th><th rowspan="2" bgcolor="#efe9db">UoM</th>';
      oSec.groups.forEach(function (oGrp) {
        var sDate = mDates[oGrp.period] ? "<br>" + esc(mDates[oGrp.period]) : "";
        sHtml += '<th colspan="' + oGrp.subs.length + '" bgcolor="' + REPORT_COLORS[oGrp.color][0] + '">' + esc(oGrp.title) + sDate + '</th>';
      });
      sHtml += '</tr>';

      /* header row 2 */
      sHtml += '<tr>';
      oSec.groups.forEach(function (oGrp) {
        oGrp.subs.forEach(function (oSub) {
          sHtml += '<th bgcolor="' + REPORT_COLORS[oGrp.color][1] + '">' + esc(oSub.label) + '</th>';
        });
      });
      sHtml += '</tr>';

      /* body */
      oState.rows.forEach(function (oRow) {
        var sBg = oRow.total ? "#f9edc4" : "#ffffff";
        var sBold = oRow.total ? "font-weight:bold;" : "";
        var sSr = (oRow.SrNo === "T" ? "\u03A3" : oRow.SrNo) + (oRow.icon ? " " + oRow.icon : "");
        sHtml += '<tr><td align="center" bgcolor="' + sBg + '" style="' + sBold + '">' + esc(sSr) + '</td>' +
          '<td bgcolor="' + sBg + '" style="' + sBold + '">' + esc(oRow.Particulars) + '</td>' +
          '<td align="center" bgcolor="' + sBg + '" style="' + sBold + '">' + esc(oRow.unit || "Rs.in Lacs") + '</td>';
        oSec.groups.forEach(function (oGrp) {
          oGrp.subs.forEach(function (oSub) {
            var sBgCell = oRow.total ? "#f9edc4" : REPORT_COLORS[oGrp.color][2];
            sHtml += '<td class="' + (oSub.pct ? "pct" : "amt") + '" align="right" bgcolor="' + sBgCell + '" style="' + sBold + '">' +
              Number(oRow[oSub.field] || 0).toFixed(oSub.pct ? 1 : 2) + '</td>';
          });
        });
        sHtml += '</tr>';
      });

      var sDoc = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">' +
        '<head><meta charset="UTF-8"><style>' +
        'table{border-collapse:collapse}th,td{border:1px solid #c9d1e0;font-family:Calibri,Arial;font-size:11pt;padding:4px 6px}' +
        '.amt{mso-number-format:"\\#\\,\\#\\#0\\.00"}.pct{mso-number-format:"0\\.0\\"%\\""}' +
        '</style></head><body><table>' + sHtml + '</table></body></html>';

      var oBlob = new Blob(["\ufeff", sDoc], { type: "application/vnd.ms-excel;charset=utf-8" });
      var oLink = document.createElement("a");
      oLink.href = URL.createObjectURL(oBlob);
      oLink.download = "MIS_" + oSec.name.replace(/[^A-Za-z0-9]+/g, "_") + ".xls";
      document.body.appendChild(oLink);
      oLink.click();
      document.body.removeChild(oLink);
      setTimeout(function () { URL.revokeObjectURL(oLink.href); }, 1000);
    },

    /* =========================================================
- GRAPHICAL REPRESENTATION: EXACT UI CAPTURE INTO EXCEL (.xls)
- ========================================================= */
    _exportChart: function (oState) {
      var oDom = oState.result.getDomRef();
      if (!oDom) { MessageToast.show("Nothing to export."); return; }

      try {
        var oCanvas = this._renderChartCanvas(oDom);
        var sBase64 = oCanvas.toDataURL("image/png").split(",")[1];
        var sTitle = oState.sec.symbol + "  " + oState.sec.name + " - Graphical Representation";
        var sEscTitle = sTitle.replace(/&/g, "&").replace(/</g, "<").replace(/>/g, ">");
        var sBoundary = "----=_NextPart_MIS_Chart_001";
        var iDispW = Math.round(oCanvas.width / 2);
        var iDispH = Math.round(oCanvas.height / 2);

        /* MHTML multipart archive lets Excel open .xls natively with the full visual PNG embedded */
        var sMhtml = [
          "MIME-Version: 1.0",
          'Content-Type: multipart/related; boundary="' + sBoundary + '"',
          "",
          "--" + sBoundary,
          "Content-Type: text/html; charset=utf-8",
          "Content-Transfer-Encoding: 8bit",
          "",
          '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">',
          '<head><meta charset="UTF-8"></head>',
          "<body>",
          '<table><tr><th align="left" bgcolor="#efe9db" style="font-family:Calibri,Arial;font-size:14pt;padding:6px 10px;border:1px solid #c9d1e0;">' + sEscTitle + "</th></tr></table>",
          '<br><img src="chart.png" width="' + iDispW + '" height="' + iDispH + '">',
          "</body></html>",
          "",
          "--" + sBoundary,
          "Content-Type: image/png",
          "Content-Transfer-Encoding: base64",
          "Content-Location: chart.png",
          "",
          sBase64,
          "",
          "--" + sBoundary + "--"
        ].join("\r\n");

        var oBlob = new Blob([sMhtml], { type: "application/vnd.ms-excel;charset=utf-8" });
        var oLink = document.createElement("a");
        oLink.href = URL.createObjectURL(oBlob);
        oLink.download = "MIS_" + oState.sec.name.replace(/[^A-Za-z0-9]+/g, "_") + "_Chart.xls";
        document.body.appendChild(oLink);
        oLink.click();
        document.body.removeChild(oLink);
        setTimeout(function () { URL.revokeObjectURL(oLink.href); }, 1000);
      } catch (oErr) {
        MessageBox.error("Chart export failed: " + (oErr.message || oErr));
      }
    },

    /* Captures the exact live UI layout, cards, bars, SVG donut, meters & wrapped text to Canvas */
    _renderChartCanvas: function (oRoot) {
      var nScale = 2;
      var nPad = 12;
      var oRootRect = oRoot.getBoundingClientRect();
      var nWidth = Math.max(1, Math.ceil(oRootRect.width)) + nPad * 2;
      var nHeight = Math.max(1, Math.ceil(oRootRect.height)) + nPad * 2;

      var oCanvas = document.createElement("canvas");
      oCanvas.width = nWidth * nScale;
      oCanvas.height = nHeight * nScale;
      var ctx = oCanvas.getContext("2d");
      ctx.scale(nScale, nScale);

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, nWidth, nHeight);

      var roundRect = function (x, y, w, h, r) {
        r = Math.max(0, Math.min(r, w / 2, h / 2));
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
      };

      var drawWrappedText = function (sText, x, y, maxW, lineH, sAlign, wBox) {
        var aWords = sText.split(/\s+/);
        var sLine = "";
        var aLines = [];
        aWords.forEach(function (sWord) {
          var sTest = sLine ? sLine + " " + sWord : sWord;
          if (ctx.measureText(sTest).width > maxW && sLine) {
            aLines.push(sLine);
            sLine = sWord;
          } else {
            sLine = sTest;
          }
        });
        if (sLine) { aLines.push(sLine); }

        aLines.forEach(function (sL, idx) {
          var drawX = x;
          if (sAlign === "center") {
            ctx.textAlign = "center";
            drawX = x + wBox / 2;
          } else if (sAlign === "right") {
            ctx.textAlign = "right";
            drawX = x + wBox;
          } else {
            ctx.textAlign = "left";
          }
          ctx.fillText(sL, drawX, y + lineH * (idx + 0.5));
        });
      };

      var drawNode = function (oEl) {
        if (oEl.nodeType !== 1) { return; }
        var oStyle = window.getComputedStyle(oEl);
        if (oStyle.display === "none" || oStyle.visibility === "hidden") { return; }

        var r = oEl.getBoundingClientRect();
        var x = r.left - oRootRect.left + nPad;
        var y = r.top - oRootRect.top + nPad;
        var w = r.width;
        var h = r.height;
        if (w <= 0 || h <= 0) { return; }

        var nRadius = parseFloat(oStyle.borderTopLeftRadius) || 0;
        var sBg = oStyle.backgroundColor;
        if (sBg && sBg !== "rgba(0, 0, 0, 0)" && sBg !== "transparent") {
          ctx.fillStyle = sBg;
          roundRect(x, y, w, h, nRadius);
          ctx.fill();
        }

        /* Borders: full box border, left accent strip (.misCard), or bottom axis line (.misPlot) */
        var bTop = parseFloat(oStyle.borderTopWidth) || 0;
        var bLeft = parseFloat(oStyle.borderLeftWidth) || 0;
        var bBottom = parseFloat(oStyle.borderBottomWidth) || 0;
        if (bTop > 0 && bLeft === bTop) {
          ctx.strokeStyle = oStyle.borderTopColor;
          ctx.lineWidth = bTop;
          roundRect(x + bTop / 2, y + bTop / 2, w - bTop, h - bTop, nRadius);
          ctx.stroke();
        } else {
          if (bLeft > 0) {
            ctx.save();
            roundRect(x, y, w, h, nRadius);
            ctx.clip();
            ctx.fillStyle = oStyle.borderLeftColor;
            ctx.fillRect(x, y, bLeft, h);
            ctx.restore();
          }
          if (bBottom > 0) {
            ctx.fillStyle = oStyle.borderBottomColor;
            ctx.fillRect(x, y + h - bBottom, w, bBottom);
          }
        }

        /* SVG Donut Chart */
        if (oEl.tagName.toLowerCase() === "svg") {
          var cx = x + w / 2;
          var cy = y + h / 2;
          var scaleSvg = w / 36;
          var rad = 15.9155 * scaleSvg;
          var lw = 5 * scaleSvg;
          oEl.querySelectorAll("circle").forEach(function (c) {
            var sStroke = c.getAttribute("stroke");
            var sDash = c.getAttribute("stroke-dasharray");
            var nOff = parseFloat(c.getAttribute("stroke-dashoffset") || "0");
            ctx.beginPath();
            ctx.strokeStyle = sStroke;
            ctx.lineWidth = lw;
            if (!sDash) {
              ctx.arc(cx, cy, rad, 0, Math.PI * 2);
            } else {
              var nPct = parseFloat(sDash.split(" ")[0]);
              var aStart = (-90 + (-nOff * 3.6)) * Math.PI / 180;
              var aEnd = aStart + (nPct * 3.6) * Math.PI / 180;
              ctx.arc(cx, cy, rad, aStart, aEnd);
            }
            ctx.stroke();
          });
          return;
        }

        /* Direct Text Content (supports single-line, ellipsis, and multi-line wrapped text) */
        Array.prototype.forEach.call(oEl.childNodes, function (oChild) {
          if (oChild.nodeType === 3 && oChild.nodeValue.trim()) {
            var sText = oChild.nodeValue.trim();
            var oRange = document.createRange();
            oRange.selectNodeContents(oChild);
            var tr = oRange.getBoundingClientRect();

            var nFontSize = parseFloat(oStyle.fontSize) || 13;
            var nLineH = parseFloat(oStyle.lineHeight) || (nFontSize * 1.25);
            var pLeft = parseFloat(oStyle.paddingLeft) || 0;
            var pRight = parseFloat(oStyle.paddingRight) || 0;
            var innerW = Math.max(10, w - pLeft - pRight);

            ctx.font = (oStyle.fontWeight || "400") + " " + oStyle.fontSize + " " + oStyle.fontFamily;
            ctx.fillStyle = oStyle.color;
            ctx.textBaseline = "middle";

            var sAlign = oStyle.textAlign;
            var tx = tr.left - oRootRect.left + nPad;
            var ty = tr.top - oRootRect.top + nPad;

            if (tr.height > nLineH * 1.5 && oStyle.whiteSpace !== "nowrap") {
              drawWrappedText(sText, x + pLeft, ty, innerW, nLineH, sAlign, innerW);
            } else {
              if (sAlign === "center") {
                ctx.textAlign = "center";
                tx = x + w / 2;
              } else if (sAlign === "right") {
                ctx.textAlign = "right";
                tx = x + w - pRight;
              } else {
                ctx.textAlign = "left";
              }
              ctx.fillText(sText, tx, ty + tr.height / 2);
            }
          }
        });

        Array.prototype.forEach.call(oEl.children, drawNode);
      };

      drawNode(oRoot);
      return oCanvas;
    },

    /* =========================================================
- VALUE HELP
- ========================================================= */
    _onValueHelp: function (sKey, oState, oEvent) {
      var oConfig = VALUE_HELPS[sKey];
      this._oActiveInput = oEvent.getSource();

      // Do not filter ProfitCenterVH by CompanyCode (I_ProfitCenterStdVH uses ControllingArea, not CompanyCode)
      this._mVhBase[sKey] = [];

      if (!this._mVhDialogs[sKey]) {
        var fnFilter = function (oSearchEvent) {
          var sValue = (oSearchEvent.getParameter("value") || "").trim();
          var oBinding = oSearchEvent.getSource().getBinding("items");
          var aFilters = this._mVhBase[sKey].slice();
          if (sValue) {
            aFilters.push(new Filter({
              filters: [
                new Filter(oConfig.keyField, FilterOperator.Contains, sValue),
                new Filter(oConfig.descField, FilterOperator.Contains, sValue)
              ],
              and: false
            }));
          }
          if (oBinding) { oBinding.filter(aFilters); }
        }.bind(this);

        var oDialog = new SelectDialog({
          title: oConfig.title,
          growing: true,
          growingThreshold: 50,
          search: fnFilter,
          liveChange: fnFilter,
          confirm: function (oConfirmEvent) {
            var oItem = oConfirmEvent.getParameter("selectedItem");
            if (oItem && this._oActiveInput) { this._oActiveInput.setValue(oItem.getTitle()); }
          }.bind(this)
        });
        oDialog.bindAggregation("items", {
          path: oConfig.entitySet,
          parameters: { $$ownRequest: true },
          template: new StandardListItem({
            title: "{" + oConfig.keyField + "}",
            description: "{" + oConfig.descField + "}"
          })
        });
        this.getView().addDependent(oDialog);
        this._mVhDialogs[sKey] = oDialog;
      }

      var oBinding = this._mVhDialogs[sKey].getBinding("items");
      if (oBinding) { oBinding.filter(this._mVhBase[sKey]); }
      this._mVhDialogs[sKey].open();
    }

  });
});