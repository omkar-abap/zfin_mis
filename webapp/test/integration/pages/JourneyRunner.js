sap.ui.define([
    "sap/fe/test/JourneyRunner",
	"zfinmis/test/integration/pages/RecMisMain.gen"
], function (JourneyRunner, RecMisMainGenerated) {
    'use strict';

    const runner = new JourneyRunner({
        launchUrl: sap.ui.require.toUrl('zfinmis') + '/test/flp.html#app-preview',
        pages: {
			onTheRecMisMainGenerated: RecMisMainGenerated
        },
        async: true
    });

    return runner;
});

