import { S as Stanza, d as defineStanzaElement } from './stanza-a61f9e15.js';
import { r as referenceToChrAssembly, a as refAlt, c as caddPhred } from './display-3a18fc32.js';
import { R as ROBOTO_CONDENSED_CSS_URL } from './constants-c005a6eb.js';
import { b as buildSparqlistApiUrl, f as fetchSparqlBindings, r as requireFirstBinding, d as describeVariantIdentifier } from './sparqlist-0870b0c9.js';
import './frequency-9d3406e7.js';
import './utils-97dc77a0.js';

// ============================================================
// データ変換（バインディング → 表示データ）
// ============================================================
/**
 * variant_summary バインディング1件をテンプレート表示データへ変換する。
 *
 * 変換内容:
 * - reference URI → chr / assembly の分離
 * - ref / alt → display.refAlt() で表示文字列・長さフィールドに展開
 * - cadd_phred 生スコア → 表示文字列 + CSS クラス + ラベル
 */
const convertSummaryBindingToDisplayData = (binding) => {
    const { reference, cadd_phred: caddPhredScore, ...sharedFields } = binding;
    const displayData = {
        ...sharedFields,
        ...referenceToChrAssembly(reference),
    };
    // ref / alt の長さが4文字を超える場合は "ACGT..." に省略する（display.refAlt の仕様）
    Object.assign(displayData, refAlt(binding.ref, binding.alt));
    Object.assign(displayData, caddPhred(caddPhredScore));
    return displayData;
};
/**
 * 重なり合う遺伝子（例: BRCA2 と ZAR1L）を取りこぼさないよう、全バインディングを HGNC ID ごとに集約する。
 * SPARQL は遺伝子ごとに別バインディングを返すため、先頭1件だけを見ると片方の遺伝子しか表示されない。
 * バリアントが遺伝子領域外の場合は symbol が未束縛なので空配列になる。
 * 表示順を毎回同じにするため、シンボルのアルファベット順に並べる。
 */
const convertSummaryBindingsToGeneDisplayData = (bindings) => {
    const genesByKey = new Map();
    for (const binding of bindings) {
        if (!binding.symbol) {
            continue;
        }
        const key = binding.hgnc ?? binding.symbol;
        if (genesByKey.has(key)) {
            continue;
        }
        genesByKey.set(key, {
            symbol: binding.symbol,
            // TogoVar内部の遺伝子ページへのリンク。hgnc は "http://identifiers.org/hgnc/{id}" 形式のURIなので末尾のIDを取り出す。
            hgnc_url: binding.hgnc
                ? `/gene/${binding.hgnc.split("/").pop()}`
                : undefined,
            approved_name: binding.approved_name,
        });
    }
    return [...genesByKey.values()].sort((a, b) => (a.symbol ?? "").localeCompare(b.symbol ?? ""));
};
// ============================================================
// Stanza クラス
// ============================================================
class VariantSummary extends Stanza {
    /**
     * Togostanza フレームワークが描画ごとに呼び出すエントリーポイント。
     * variant_summary の結果に gene/hgnc/symbol/approved_name も含まれるため、
     * 1回の fetch のみで済ませている。
     */
    async render() {
        // フォントは描画前に非同期ロード開始しておく（ロード完了を待たず続行する）
        this.importWebFontCSS(ROBOTO_CONDENSED_CSS_URL);
        const params = this.params;
        const templateParams = { params };
        try {
            const summaryApiUrl = buildSparqlistApiUrl("variant_summary", params);
            const bindings = await fetchSparqlBindings(summaryApiUrl);
            const firstBinding = requireFirstBinding(bindings, `Variant not found for ${describeVariantIdentifier(params)}`);
            templateParams.result =
                convertSummaryBindingToDisplayData(firstBinding);
            templateParams.genes =
                convertSummaryBindingsToGeneDisplayData(bindings);
        }
        catch (reason) {
            templateParams.error = {
                message: reason instanceof Error ? reason.message : String(reason),
            };
        }
        this.renderTemplate({
            template: "stanza.html.hbs",
            parameters: templateParams,
        });
    }
}

var stanzaModule = /*#__PURE__*/Object.freeze({
  __proto__: null,
  'default': VariantSummary
});

var metadata = {
	"@context": {
	stanza: "http://togostanza.org/resource/stanza#"
},
	"@id": "variant-summary",
	"stanza:label": "Variant / Summary",
	"stanza:definition": "Display summary information",
	"stanza:type": "Stanza",
	"stanza:display": "Table",
	"stanza:provider": "TogoVar",
	"stanza:license": "MIT",
	"stanza:author": "Daisuke Satoh",
	"stanza:address": "daisuke.satoh@lifematics.co.jp",
	"stanza:contributor": [
],
	"stanza:created": "2019-04-22",
	"stanza:updated": "2026-09-07",
	"stanza:parameter": [
	{
		"stanza:key": "tgv_id",
		"stanza:example": "tgv219804",
		"stanza:description": "TogoVar ID (required if variant is not given)",
		"stanza:required": false
	},
	{
		"stanza:key": "variant",
		"stanza:example": "1-12345-A-T",
		"stanza:description": "Variant in VCF notation CHROM-POS-REF-ALT (required if tgv_id is not given)",
		"stanza:required": false
	},
	{
		"stanza:key": "sparqlist",
		"stanza:example": "https://stg-grch38.togovar.org/sparqlist",
		"stanza:description": "SPARQList URL (required)",
		"stanza:required": true
	}
],
	"stanza:about-link-placement": "bottom-right",
	"stanza:style": [
]
};

var templates = [
  ["stanza.html.hbs", {"0":function(container,depth0,helpers,partials,data) {
    var helper, lookupProperty = container.lookupProperty || function(parent, propertyName) {
        if (Object.prototype.hasOwnProperty.call(parent, propertyName)) {
          return parent[propertyName];
        }
        return undefined
    };

  return "  <div class=\"alert alert-danger\">"
    + container.escapeExpression(((helper = (helper = lookupProperty(helpers,"message") || (depth0 != null ? lookupProperty(depth0,"message") : depth0)) != null ? helper : container.hooks.helperMissing),(typeof helper === "function" ? helper.call(depth0 != null ? depth0 : (container.nullContext || {}),{"name":"message","hash":{},"data":data,"loc":{"start":{"line":2,"column":34},"end":{"line":2,"column":45}}}) : helper)))
    + "</div>\n";
},"1":function(container,depth0,helpers,partials,data) {
    var stack1, alias1=depth0 != null ? depth0 : (container.nullContext || {}), lookupProperty = container.lookupProperty || function(parent, propertyName) {
        if (Object.prototype.hasOwnProperty.call(parent, propertyName)) {
          return parent[propertyName];
        }
        return undefined
    };

  return "  <div>\n    <dl class=\"variant-summary-list\">\n      <dt>Position</dt>\n      <dd class=\"-left\">\n"
    + ((stack1 = lookupProperty(helpers,"with").call(alias1,(depth0 != null ? lookupProperty(depth0,"result") : depth0),{"name":"with","hash":{},"fn":container.program(2, data, 0),"inverse":container.noop,"data":data,"loc":{"start":{"line":8,"column":8},"end":{"line":11,"column":17}}})) != null ? stack1 : "")
    + "      </dd>\n\n      <dt>Ref / Alt</dt>\n      <dd>\n"
    + ((stack1 = lookupProperty(helpers,"with").call(alias1,(depth0 != null ? lookupProperty(depth0,"result") : depth0),{"name":"with","hash":{},"fn":container.program(3, data, 0),"inverse":container.noop,"data":data,"loc":{"start":{"line":16,"column":8},"end":{"line":21,"column":17}}})) != null ? stack1 : "")
    + "      </dd>\n\n      <dt class=\"gene-label\">HGNC</dt>\n      <dd class=\"gene-value -left\">\n"
    + ((stack1 = lookupProperty(helpers,"if").call(alias1,((stack1 = (depth0 != null ? lookupProperty(depth0,"genes") : depth0)) != null ? lookupProperty(stack1,"length") : stack1),{"name":"if","hash":{},"fn":container.program(4, data, 0),"inverse":container.program(8, data, 0),"data":data,"loc":{"start":{"line":30,"column":8},"end":{"line":49,"column":15}}})) != null ? stack1 : "")
    + "      </dd>\n\n"
    + ((stack1 = lookupProperty(helpers,"with").call(alias1,(depth0 != null ? lookupProperty(depth0,"result") : depth0),{"name":"with","hash":{},"fn":container.program(9, data, 0),"inverse":container.noop,"data":data,"loc":{"start":{"line":52,"column":6},"end":{"line":64,"column":15}}})) != null ? stack1 : "")
    + "    </dl>\n  </div>\n";
},"2":function(container,depth0,helpers,partials,data) {
    var helper, alias1=depth0 != null ? depth0 : (container.nullContext || {}), alias2=container.hooks.helperMissing, alias3="function", alias4=container.escapeExpression, lookupProperty = container.lookupProperty || function(parent, propertyName) {
        if (Object.prototype.hasOwnProperty.call(parent, propertyName)) {
          return parent[propertyName];
        }
        return undefined
    };

  return "          <span class=\"chromosome\">"
    + alias4(((helper = (helper = lookupProperty(helpers,"chr") || (depth0 != null ? lookupProperty(depth0,"chr") : depth0)) != null ? helper : alias2),(typeof helper === alias3 ? helper.call(alias1,{"name":"chr","hash":{},"data":data,"loc":{"start":{"line":9,"column":35},"end":{"line":9,"column":42}}}) : helper)))
    + "</span>:<span class=\"position\">"
    + alias4(((helper = (helper = lookupProperty(helpers,"position") || (depth0 != null ? lookupProperty(depth0,"position") : depth0)) != null ? helper : alias2),(typeof helper === alias3 ? helper.call(alias1,{"name":"position","hash":{},"data":data,"loc":{"start":{"line":9,"column":73},"end":{"line":9,"column":85}}}) : helper)))
    + "</span>\n          <span class=\"assembly\">("
    + alias4(((helper = (helper = lookupProperty(helpers,"assembly") || (depth0 != null ? lookupProperty(depth0,"assembly") : depth0)) != null ? helper : alias2),(typeof helper === alias3 ? helper.call(alias1,{"name":"assembly","hash":{},"data":data,"loc":{"start":{"line":10,"column":34},"end":{"line":10,"column":46}}}) : helper)))
    + ")</span>\n";
},"3":function(container,depth0,helpers,partials,data) {
    var helper, alias1=depth0 != null ? depth0 : (container.nullContext || {}), alias2=container.hooks.helperMissing, alias3="function", alias4=container.escapeExpression, lookupProperty = container.lookupProperty || function(parent, propertyName) {
        if (Object.prototype.hasOwnProperty.call(parent, propertyName)) {
          return parent[propertyName];
        }
        return undefined
    };

  return "          <div class=\"ref-alt\">\n            <span class=\"ref\" data-sum=\""
    + alias4(((helper = (helper = lookupProperty(helpers,"ref_length") || (depth0 != null ? lookupProperty(depth0,"ref_length") : depth0)) != null ? helper : alias2),(typeof helper === alias3 ? helper.call(alias1,{"name":"ref_length","hash":{},"data":data,"loc":{"start":{"line":18,"column":40},"end":{"line":18,"column":54}}}) : helper)))
    + "\">"
    + alias4(((helper = (helper = lookupProperty(helpers,"ref") || (depth0 != null ? lookupProperty(depth0,"ref") : depth0)) != null ? helper : alias2),(typeof helper === alias3 ? helper.call(alias1,{"name":"ref","hash":{},"data":data,"loc":{"start":{"line":18,"column":56},"end":{"line":18,"column":63}}}) : helper)))
    + "</span><span class=\"arrow\"></span><span\n              class=\"alt\" data-sum=\""
    + alias4(((helper = (helper = lookupProperty(helpers,"alt_length") || (depth0 != null ? lookupProperty(depth0,"alt_length") : depth0)) != null ? helper : alias2),(typeof helper === alias3 ? helper.call(alias1,{"name":"alt_length","hash":{},"data":data,"loc":{"start":{"line":19,"column":36},"end":{"line":19,"column":50}}}) : helper)))
    + "\">"
    + alias4(((helper = (helper = lookupProperty(helpers,"alt") || (depth0 != null ? lookupProperty(depth0,"alt") : depth0)) != null ? helper : alias2),(typeof helper === alias3 ? helper.call(alias1,{"name":"alt","hash":{},"data":data,"loc":{"start":{"line":19,"column":52},"end":{"line":19,"column":59}}}) : helper)))
    + "</span>\n          </div>\n";
},"4":function(container,depth0,helpers,partials,data) {
    var stack1, lookupProperty = container.lookupProperty || function(parent, propertyName) {
        if (Object.prototype.hasOwnProperty.call(parent, propertyName)) {
          return parent[propertyName];
        }
        return undefined
    };

  return "          <ul class=\"gene-list\">\n"
    + ((stack1 = lookupProperty(helpers,"each").call(depth0 != null ? depth0 : (container.nullContext || {}),(depth0 != null ? lookupProperty(depth0,"genes") : depth0),{"name":"each","hash":{},"fn":container.program(5, data, 0),"inverse":container.noop,"data":data,"loc":{"start":{"line":32,"column":12},"end":{"line":45,"column":21}}})) != null ? stack1 : "")
    + "          </ul>\n";
},"5":function(container,depth0,helpers,partials,data) {
    var stack1, helper, alias1=depth0 != null ? depth0 : (container.nullContext || {}), lookupProperty = container.lookupProperty || function(parent, propertyName) {
        if (Object.prototype.hasOwnProperty.call(parent, propertyName)) {
          return parent[propertyName];
        }
        return undefined
    };

  return "              <li class=\"gene\">\n                <span class=\"source\">\n                  <span class=\"source-name\">Approved symbol</span>\n                  <span class=\"source-value\">"
    + ((stack1 = lookupProperty(helpers,"if").call(alias1,(depth0 != null ? lookupProperty(depth0,"hgnc_url") : depth0),{"name":"if","hash":{},"fn":container.program(6, data, 0),"inverse":container.program(7, data, 0),"data":data,"loc":{"start":{"line":38,"column":45},"end":{"line":38,"column":123}}})) != null ? stack1 : "")
    + "<span class=\"source-separator\">&#8288;, </span></span>\n                </span>\n                <span class=\"source\">\n                  <span class=\"source-name\">Approved name</span>\n                  <span class=\"source-value\">"
    + container.escapeExpression(((helper = (helper = lookupProperty(helpers,"approved_name") || (depth0 != null ? lookupProperty(depth0,"approved_name") : depth0)) != null ? helper : container.hooks.helperMissing),(typeof helper === "function" ? helper.call(alias1,{"name":"approved_name","hash":{},"data":data,"loc":{"start":{"line":42,"column":45},"end":{"line":42,"column":62}}}) : helper)))
    + "</span>\n                </span>\n              </li>\n";
},"6":function(container,depth0,helpers,partials,data) {
    var helper, alias1=depth0 != null ? depth0 : (container.nullContext || {}), alias2=container.hooks.helperMissing, alias3="function", alias4=container.escapeExpression, lookupProperty = container.lookupProperty || function(parent, propertyName) {
        if (Object.prototype.hasOwnProperty.call(parent, propertyName)) {
          return parent[propertyName];
        }
        return undefined
    };

  return "<a href=\""
    + alias4(((helper = (helper = lookupProperty(helpers,"hgnc_url") || (depth0 != null ? lookupProperty(depth0,"hgnc_url") : depth0)) != null ? helper : alias2),(typeof helper === alias3 ? helper.call(alias1,{"name":"hgnc_url","hash":{},"data":data,"loc":{"start":{"line":38,"column":70},"end":{"line":38,"column":82}}}) : helper)))
    + "\">"
    + alias4(((helper = (helper = lookupProperty(helpers,"symbol") || (depth0 != null ? lookupProperty(depth0,"symbol") : depth0)) != null ? helper : alias2),(typeof helper === alias3 ? helper.call(alias1,{"name":"symbol","hash":{},"data":data,"loc":{"start":{"line":38,"column":84},"end":{"line":38,"column":94}}}) : helper)))
    + "</a>";
},"7":function(container,depth0,helpers,partials,data) {
    var helper, lookupProperty = container.lookupProperty || function(parent, propertyName) {
        if (Object.prototype.hasOwnProperty.call(parent, propertyName)) {
          return parent[propertyName];
        }
        return undefined
    };

  return container.escapeExpression(((helper = (helper = lookupProperty(helpers,"symbol") || (depth0 != null ? lookupProperty(depth0,"symbol") : depth0)) != null ? helper : container.hooks.helperMissing),(typeof helper === "function" ? helper.call(depth0 != null ? depth0 : (container.nullContext || {}),{"name":"symbol","hash":{},"data":data,"loc":{"start":{"line":38,"column":106},"end":{"line":38,"column":116}}}) : helper)));
},"8":function(container,depth0,helpers,partials,data) {
    return "          <span class=\"not-available\">N/A</span>\n";
},"9":function(container,depth0,helpers,partials,data) {
    var stack1, lookupProperty = container.lookupProperty || function(parent, propertyName) {
        if (Object.prototype.hasOwnProperty.call(parent, propertyName)) {
          return parent[propertyName];
        }
        return undefined
    };

  return "        <dt class=\"cadd-label\">CADD (PHRED score)</dt>\n        <dd class=\"cadd-value\">\n"
    + ((stack1 = lookupProperty(helpers,"if").call(depth0 != null ? depth0 : (container.nullContext || {}),(depth0 != null ? lookupProperty(depth0,"cadd_phred") : depth0),{"name":"if","hash":{},"fn":container.program(10, data, 0),"inverse":container.program(11, data, 0),"data":data,"loc":{"start":{"line":55,"column":10},"end":{"line":62,"column":17}}})) != null ? stack1 : "")
    + "        </dd>\n";
},"10":function(container,depth0,helpers,partials,data) {
    var helper, alias1=depth0 != null ? depth0 : (container.nullContext || {}), alias2=container.hooks.helperMissing, alias3="function", alias4=container.escapeExpression, lookupProperty = container.lookupProperty || function(parent, propertyName) {
        if (Object.prototype.hasOwnProperty.call(parent, propertyName)) {
          return parent[propertyName];
        }
        return undefined
    };

  return "            <span\n              class=\"variant-function\"\n              data-function=\""
    + alias4(((helper = (helper = lookupProperty(helpers,"cadd_phred_class") || (depth0 != null ? lookupProperty(depth0,"cadd_phred_class") : depth0)) != null ? helper : alias2),(typeof helper === alias3 ? helper.call(alias1,{"name":"cadd_phred_class","hash":{},"data":data,"loc":{"start":{"line":58,"column":29},"end":{"line":58,"column":49}}}) : helper)))
    + "\"\n            >"
    + alias4(((helper = (helper = lookupProperty(helpers,"cadd_phred") || (depth0 != null ? lookupProperty(depth0,"cadd_phred") : depth0)) != null ? helper : alias2),(typeof helper === alias3 ? helper.call(alias1,{"name":"cadd_phred","hash":{},"data":data,"loc":{"start":{"line":59,"column":13},"end":{"line":59,"column":27}}}) : helper)))
    + "</span>\n";
},"11":function(container,depth0,helpers,partials,data) {
    return "            <span class=\"not-available\">N/A</span>\n";
},"compiler":[8,">= 4.3.0"],"main":function(container,depth0,helpers,partials,data) {
    var stack1, lookupProperty = container.lookupProperty || function(parent, propertyName) {
        if (Object.prototype.hasOwnProperty.call(parent, propertyName)) {
          return parent[propertyName];
        }
        return undefined
    };

  return ((stack1 = lookupProperty(helpers,"with").call(depth0 != null ? depth0 : (container.nullContext || {}),(depth0 != null ? lookupProperty(depth0,"error") : depth0),{"name":"with","hash":{},"fn":container.program(0, data, 0),"inverse":container.program(1, data, 0),"data":data,"loc":{"start":{"line":1,"column":0},"end":{"line":67,"column":9}}})) != null ? stack1 : "");
},"useData":true}]
];

const url = import.meta.url.replace(/\?.*$/, '');

defineStanzaElement({stanzaModule, metadata, templates, url});
//# sourceMappingURL=variant-summary.js.map
