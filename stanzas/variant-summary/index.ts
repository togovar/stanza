import Stanza from "togostanza/stanza";

import * as display from "@/lib/display";
import { ROBOTO_CONDENSED_CSS_URL } from "@/lib/constants";
import {
  buildSparqlistApiUrl,
  describeVariantIdentifier,
  fetchSparqlBindings,
  requireFirstBinding,
} from "@/lib/sparqlist";
import type { NumericInput } from "@/lib/frequency";
import type {
  SparqlistStanzaParams,
  SparqlistTemplateRenderParams,
} from "@/lib/types";

// ============================================================
// 型定義
// ============================================================

/**
 * variant_summary API のバインディングローデータ。
 * reference フィールドは "…/chr/assembly" 形式の URI で、表示前に分解が必要。
 */
interface VariantSummarySparqlBinding {
  /** 染色体・アセンブリを含む参照ゲノムURI（例: "http://identifiers.org/hco/1/GRCh38"） */
  reference?: string;
  type?: string;
  position?: string;
  ref?: string;
  alt?: string;
  gene?: string; // Ensembl 遺伝子 URI
  hgnc?: string; // "http://identifiers.org/hgnc/{id}" 形式のURI。リンクに直接使える。
  symbol?: string; // HGNC 承認シンボル（例: "PLEKHG5"）
  approved_name?: string; // HGNC 承認名（例: "pleckstrin homology and RhoGEF..."）
  /** バリアント単位のCADD PHRED score。annotationが無い場合は未束縛。 */
  cadd_phred?: NumericInput;
}

/**
 * Handlebars テンプレートへ渡す variant_summary の表示データ。
 * reference URI を分解した chr / assembly を追加し、
 * ref / alt は表示用に整形済みの値に差し替えてある。
 * gene/hgnc/symbol/approved_name は GeneDisplayData 側で扱うため除外する。
 */
interface VariantSummaryDisplayData extends Omit<
  VariantSummarySparqlBinding,
  "reference" | "gene" | "hgnc" | "symbol" | "approved_name" | "cadd_phred"
> {
  chr?: string;
  assembly?: string;
  /** display.refAlt() が展開する表示用フィールド群 */
  ref?: string;
  alt?: string;
  ref_length?: number;
  alt_length?: number;
  /** display.caddPhred() が展開する表示用フィールド群 */
  cadd_phred?: string;
  cadd_phred_class?: string;
  cadd_phred_label?: string;
}

/**
 * Handlebars テンプレートへ渡す遺伝子の表示データ。
 * 重なり合う遺伝子ごとに返る binding を HGNC ID 単位で1件に集約している。
 */
interface GeneDisplayData {
  symbol?: string;
  /** TogoVar内部の遺伝子ページへのリンク(`/gene/{hgnc_id}`)。テンプレートでリンクの href に直接使える。 */
  hgnc_url?: string;
  approved_name?: string;
}

/** renderTemplate に渡すパラメータ全体。エラー時は result を持たない。 */
interface TemplateRenderParams
  extends SparqlistTemplateRenderParams<VariantSummaryDisplayData> {
  /** 遺伝子情報。重なり合う遺伝子があれば複数件、遺伝子領域外なら空配列。 */
  genes?: GeneDisplayData[];
}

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
const convertSummaryBindingToDisplayData = (
  binding: VariantSummarySparqlBinding,
): VariantSummaryDisplayData => {
  const { reference, cadd_phred: caddPhredScore, ...sharedFields } = binding;

  const displayData: VariantSummaryDisplayData = {
    ...sharedFields,
    ...display.referenceToChrAssembly(reference),
  };

  // ref / alt の長さが4文字を超える場合は "ACGT..." に省略する（display.refAlt の仕様）
  Object.assign(displayData, display.refAlt(binding.ref, binding.alt));
  Object.assign(displayData, display.caddPhred(caddPhredScore));

  return displayData;
};

/**
 * 重なり合う遺伝子（例: BRCA2 と ZAR1L）を取りこぼさないよう、全バインディングを HGNC ID ごとに集約する。
 * SPARQL は遺伝子ごとに別バインディングを返すため、先頭1件だけを見ると片方の遺伝子しか表示されない。
 * バリアントが遺伝子領域外の場合は symbol が未束縛なので空配列になる。
 * 表示順を毎回同じにするため、シンボルのアルファベット順に並べる。
 */
const convertSummaryBindingsToGeneDisplayData = (
  bindings: VariantSummarySparqlBinding[],
): GeneDisplayData[] => {
  const genesByKey = new Map<string, GeneDisplayData>();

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

  return [...genesByKey.values()].sort((a, b) =>
    (a.symbol ?? "").localeCompare(b.symbol ?? ""),
  );
};

// ============================================================
// Stanza クラス
// ============================================================

export default class VariantSummary extends Stanza {
  /**
   * Togostanza フレームワークが描画ごとに呼び出すエントリーポイント。
   * variant_summary の結果に gene/hgnc/symbol/approved_name も含まれるため、
   * 1回の fetch のみで済ませている。
   */
  async render(): Promise<void> {
    // フォントは描画前に非同期ロード開始しておく（ロード完了を待たず続行する）
    this.importWebFontCSS(ROBOTO_CONDENSED_CSS_URL);

    const params = this.params as SparqlistStanzaParams;

    const templateParams: TemplateRenderParams = { params };

    try {
      const summaryApiUrl = buildSparqlistApiUrl("variant_summary", params);
      const bindings =
        await fetchSparqlBindings<VariantSummarySparqlBinding>(summaryApiUrl);
      const firstBinding = requireFirstBinding(
        bindings,
        `Variant not found for ${describeVariantIdentifier(params)}`,
      );

      templateParams.result =
        convertSummaryBindingToDisplayData(firstBinding);
      templateParams.genes =
        convertSummaryBindingsToGeneDisplayData(bindings);
    } catch (reason) {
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
