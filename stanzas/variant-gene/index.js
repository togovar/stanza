import Stanza from "togostanza/stanza";
import {unwrapValueFromBinding} from "togostanza/utils";

import {ROBOTO_CONDENSED_CSS_URL} from "@/lib/constants";
import {buildIdentifierQueryString} from "@/lib/sparqlist";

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

export default class VariantGene extends Stanza {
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
