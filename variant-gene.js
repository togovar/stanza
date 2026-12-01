import { S as Stanza, d as defineStanzaElement } from './stanza-a61f9e15.js';
import { u as unwrapValueFromBinding } from './utils-97dc77a0.js';
import { R as ROBOTO_CONDENSED_CSS_URL } from './constants-c005a6eb.js';
import { a as buildIdentifierQueryString } from './sparqlist-0870b0c9.js';

/**
 * 重なり合う遺伝子（例: BRCA2 と ZAR1L）を混ぜずに表示するため、バインディングを HGNC ID ごとにまとめる。
 * SPARQL は遺伝子 × 別名ごとに1行返すので、全行をまとめて集約すると
 * 先頭遺伝子の名前・リンクに他の遺伝子のシンボルや別名が混ざってしまう。
 * 表示順を毎回同じにするため、シンボルのアルファベット順に並べる。
 */
const groupBindingsByGene = (bindings) => {
  const genesByKey = new Map();

  for (const binding of bindings) {
    if (!binding.hgnc || !binding.symbol) {
      continue;
    }

    let gene = genesByKey.get(binding.hgnc);
    if (!gene) {
      gene = {
        href: `/gene/${binding.hgnc.split("/").slice(-1)[0]}`,
        symbol: binding.symbol,
        approved_name: binding.approved_name,
        synonym: [],
      };
      genesByKey.set(binding.hgnc, gene);
    }

    if (binding.synonym && !gene.synonym.includes(binding.synonym)) {
      gene.synonym.push(binding.synonym);
    }
  }

  return [...genesByKey.values()].sort((a, b) => a.symbol.localeCompare(b.symbol));
};

class VariantGene extends Stanza {
  // Togostanza が描画ごとに呼ぶ入口。遺伝子ごとのブロックに分けてテンプレートへ渡す。
  async render() {
    this.importWebFontCSS(ROBOTO_CONDENSED_CSS_URL);

    // tgv_id が無いバリアント（TogoVar未登録）は variant(CHROM-POS-REF-ALT) で解決する。
    // sparqlist側は tgv_id があれば優先し、無ければ variant を使う。
    const queryString = buildIdentifierQueryString(this.params ?? {});
    const sparqlist = (this.params?.sparqlist || "/sparqlist").concat(`/api/variant_gene?${queryString}`);

    const r = await fetch(sparqlist, {
      method: "GET",
      headers: {
        "Accept": "application/json",
      },
    }).then(res => {
      if (res.ok) {
        return res.json();
      }
      throw new Error(sparqlist + " returns status " + res.status);
    }).then(json => {
      return {genes: groupBindingsByGene(unwrapValueFromBinding(json))};
    }).catch(e => ({error: {message: e.message}}));

    this.renderTemplate({
      template: "stanza.html.hbs",
      parameters: {
        params: this.params,
        ...r,
      },
    });
  }
}

var stanzaModule = /*#__PURE__*/Object.freeze({
  __proto__: null,
  'default': VariantGene
});

var metadata = {
	"@context": {
	stanza: "http://togostanza.org/resource/stanza#"
},
	"@id": "variant-gene",
	"stanza:label": "Variant / Gene",
	"stanza:definition": "Display genes where the variant exists",
	"stanza:type": "Stanza",
	"stanza:display": "Table",
	"stanza:provider": "TogoVar",
	"stanza:license": "MIT",
	"stanza:author": "Daisuke Satoh",
	"stanza:address": "daisuke.satoh@lifematics.co.jp",
	"stanza:contributor": [
],
	"stanza:created": "2019-04-22",
	"stanza:updated": "2026-07-27",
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
		"stanza:description": "SPARQList URL",
		"stanza:required": false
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
    var stack1, lookupProperty = container.lookupProperty || function(parent, propertyName) {
        if (Object.prototype.hasOwnProperty.call(parent, propertyName)) {
          return parent[propertyName];
        }
        return undefined
    };

  return "  <dl class=\"variant-gene-list\">\n    <dt class=\"gene-label\">HGNC</dt>\n    <dd class=\"gene-value\">\n"
    + ((stack1 = lookupProperty(helpers,"if").call(depth0 != null ? depth0 : (container.nullContext || {}),((stack1 = (depth0 != null ? lookupProperty(depth0,"genes") : depth0)) != null ? lookupProperty(stack1,"length") : stack1),{"name":"if","hash":{},"fn":container.program(2, data, 0),"inverse":container.program(7, data, 0),"data":data,"loc":{"start":{"line":10,"column":6},"end":{"line":43,"column":13}}})) != null ? stack1 : "")
    + "    </dd>\n  </dl>\n";
},"2":function(container,depth0,helpers,partials,data) {
    var stack1, lookupProperty = container.lookupProperty || function(parent, propertyName) {
        if (Object.prototype.hasOwnProperty.call(parent, propertyName)) {
          return parent[propertyName];
        }
        return undefined
    };

  return "        <ul class=\"gene-list\">\n"
    + ((stack1 = lookupProperty(helpers,"each").call(depth0 != null ? depth0 : (container.nullContext || {}),(depth0 != null ? lookupProperty(depth0,"genes") : depth0),{"name":"each","hash":{},"fn":container.program(3, data, 0),"inverse":container.noop,"data":data,"loc":{"start":{"line":12,"column":10},"end":{"line":39,"column":19}}})) != null ? stack1 : "")
    + "        </ul>\n";
},"3":function(container,depth0,helpers,partials,data) {
    var stack1, helper, alias1=depth0 != null ? depth0 : (container.nullContext || {}), alias2=container.hooks.helperMissing, alias3="function", alias4=container.escapeExpression, lookupProperty = container.lookupProperty || function(parent, propertyName) {
        if (Object.prototype.hasOwnProperty.call(parent, propertyName)) {
          return parent[propertyName];
        }
        return undefined
    };

  return "            <li class=\"gene\">\n              <div class=\"gene-row\">\n                <span class=\"source-name\">Approved symbol</span>\n                <span class=\"source-value\"><a href=\""
    + alias4(((helper = (helper = lookupProperty(helpers,"href") || (depth0 != null ? lookupProperty(depth0,"href") : depth0)) != null ? helper : alias2),(typeof helper === alias3 ? helper.call(alias1,{"name":"href","hash":{},"data":data,"loc":{"start":{"line":18,"column":52},"end":{"line":18,"column":60}}}) : helper)))
    + "\">"
    + alias4(((helper = (helper = lookupProperty(helpers,"symbol") || (depth0 != null ? lookupProperty(depth0,"symbol") : depth0)) != null ? helper : alias2),(typeof helper === alias3 ? helper.call(alias1,{"name":"symbol","hash":{},"data":data,"loc":{"start":{"line":18,"column":62},"end":{"line":18,"column":72}}}) : helper)))
    + "</a></span>\n              </div>\n              <div class=\"gene-row\">\n                <span class=\"source-name\">Approved name</span>\n                <span class=\"source-value\">"
    + alias4(((helper = (helper = lookupProperty(helpers,"approved_name") || (depth0 != null ? lookupProperty(depth0,"approved_name") : depth0)) != null ? helper : alias2),(typeof helper === alias3 ? helper.call(alias1,{"name":"approved_name","hash":{},"data":data,"loc":{"start":{"line":22,"column":43},"end":{"line":22,"column":60}}}) : helper)))
    + "</span>\n              </div>\n              <div class=\"gene-row\">\n                <span class=\"source-name\">Alias name</span>\n"
    + ((stack1 = lookupProperty(helpers,"if").call(alias1,((stack1 = (depth0 != null ? lookupProperty(depth0,"synonym") : depth0)) != null ? lookupProperty(stack1,"length") : stack1),{"name":"if","hash":{},"fn":container.program(4, data, 0),"inverse":container.program(6, data, 0),"data":data,"loc":{"start":{"line":28,"column":16},"end":{"line":36,"column":23}}})) != null ? stack1 : "")
    + "              </div>\n            </li>\n";
},"4":function(container,depth0,helpers,partials,data) {
    var stack1, lookupProperty = container.lookupProperty || function(parent, propertyName) {
        if (Object.prototype.hasOwnProperty.call(parent, propertyName)) {
          return parent[propertyName];
        }
        return undefined
    };

  return "                  <ul class=\"alias-list\">\n"
    + ((stack1 = lookupProperty(helpers,"each").call(depth0 != null ? depth0 : (container.nullContext || {}),(depth0 != null ? lookupProperty(depth0,"synonym") : depth0),{"name":"each","hash":{},"fn":container.program(5, data, 0),"inverse":container.noop,"data":data,"loc":{"start":{"line":30,"column":20},"end":{"line":32,"column":29}}})) != null ? stack1 : "")
    + "                  </ul>\n";
},"5":function(container,depth0,helpers,partials,data) {
    return "                      <li class=\"source-value\">"
    + container.escapeExpression(container.lambda(depth0, depth0))
    + "</li>\n";
},"6":function(container,depth0,helpers,partials,data) {
    return "                  <span class=\"not-available\">N/A</span>\n";
},"7":function(container,depth0,helpers,partials,data) {
    return "        <span class=\"not-available\">N/A</span>\n";
},"compiler":[8,">= 4.3.0"],"main":function(container,depth0,helpers,partials,data) {
    var stack1, lookupProperty = container.lookupProperty || function(parent, propertyName) {
        if (Object.prototype.hasOwnProperty.call(parent, propertyName)) {
          return parent[propertyName];
        }
        return undefined
    };

  return ((stack1 = lookupProperty(helpers,"with").call(depth0 != null ? depth0 : (container.nullContext || {}),(depth0 != null ? lookupProperty(depth0,"error") : depth0),{"name":"with","hash":{},"fn":container.program(0, data, 0),"inverse":container.program(1, data, 0),"data":data,"loc":{"start":{"line":1,"column":0},"end":{"line":46,"column":9}}})) != null ? stack1 : "");
},"useData":true}]
];

const url = import.meta.url.replace(/\?.*$/, '');

defineStanzaElement({stanzaModule, metadata, templates, url});
//# sourceMappingURL=variant-gene.js.map
