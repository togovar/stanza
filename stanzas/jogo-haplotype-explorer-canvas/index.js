import Stanza from 'togostanza/stanza';

export default class JogoHaplotypeExplorer extends Stanza {
  async render() {
    
    //=============================================================
    //// variables
    const aa = {Gly: "G", Ala: "A", Leu: "L", Met: "M", Phe: "F", Trp: "W", Lys: "K", Gln: "Q", Glu: "E", Ser: "S", Pro: "P", Val: "V", Ile: "I", Cys: "C", Tyr: "Y", His: "H", Arg: "R", Asn: "N", Asp: "D", Thr: "T", Ter: "X"};
    
    const tgv_api = this.params.togovar_api;
    const tgv_bdy = '{"query":{"and":[{"gene":{"relation":"eq","terms":[#hgncid]}},{"significance":{"relation":"ne","terms":["NA"]}}]}}';
    let tgv_opt = {method: 'POST', headers: {'Accept': 'application/json', 'Content-Type': 'application/json'}};
    let region_name = this.params.region_name;
    let symbol = this.params.symbol;
    let hgncid = this.params.hgnc_id;
    let jogo_api = false;
    let stanza_title = false;
    if (region_name?.match(/chr.+_\d+_\d+/)) { // Init by JoGo region name
      jogo_api = "https://jogo.csml.org/genicregion?format=json&sections=maneinfo,ahaplotypesummary,chaplotypesummary,thaplotypesummary,ghaplotypesummary,achaplotypesummary,acthaplotypesummary,actghaplotypesummary,avariants,cvariants,tvariants,gvariants&regionname=" + this.params.region_name;
      symbol = this.params.region_name.match(/^([^_]+)_/)[1];
      stanza_title = this.params.region_name;
    } else if (symbol) { // Init by  gene symbol
      jogo_api = "https://jogo.csml.org/gene?format=json&&genename=" + symbol;
      stanza_title = symbol;
    } else if (hgncid) { // Init by HGNC ID (for TogoVar)
      const togoid_api = "https://api.togoid.dbcls.jp/convert?route=hgnc%2Chgnc_symbol&report=target&format=json&ids=" + hgncid;
      const res = await fetch(togoid_api).then(res => res.json());
      symbol = res?.results?.[0];
      jogo_api = "https://jogo.csml.org/gene?format=json&&genename=" + symbol;
      stanza_title = symbol;
    }
    if (this.params.hide_header == 1) stanza_title = false;
   // if (window.location.hostname == "sparql-support.dbcls.jp") jogo_api = "https://sparql-support.dbcls.jp/api/jogo_api?url=" + encodeURIComponent(jogo_api);

    const togoid_api = "https://api.togoid.dbcls.jp/convert?route=hgnc_symbol%2Chgnc&report=target&format=json&ids=" + symbol;

    const init_search_ids = this.params.search_ids;
    const init_highlight_ids = this.params.highlight_ids;
    const init_highlight_positions = this.params.highlight_positions;
    const togovar_url = "https://togovar.org/variant/";
    const dbsnp_url = "https://www.ncbi.nlm.nih.gov/snp/";
    let init_level = this.params.level;
    if (!init_level) init_level = "act";
    
    
    let id_list = {};
    let popup_id2title = {};
    let popup_id2info = {};
    let popup_id2tgv = {};
    let popup_id2flag = {};
    let popup_id_current = false;
    let hapid2var = {};
    let hapid2color = {};

    //=============================================================
    //// construct html
    // make freq. color
    const make_freq_color = (count, total) => {
      return "rgb(127 0 255 / " + ((Math.log(count) + 0.5) / (Math.log(total) + 0.5)) + ")"
    }

    // make freq. graph html
    const make_freq_graph = (pop, rotate) => {
      let r = "";
      if (rotate) r = " r270deg";
      let html = "<ul class='freq_bar_graph" + r + "'>";
      let max = 0;
      for (const p of pop) {
	if (p.count > max) max = p.count;
      }
      for (const p of pop) {
	html += "<li class='freq_bar_li'><span class='freq_series'>" + p.label + "</span> <span class='freq_bar' style='width: calc(" + p.count + "/" + max + " * 50px)'></span> " + p.count + "</li>";
      }
      html += "</ul>";
      return html;
    }

    // make variant title html
    const make_var_title = (v) => {
      const chr_tmp = v.chr.replace(/^chr/, "");
      let ref_tmp = v.ref;
      let alt_tmp = v.alt;
      if (v.ref.length > 4) ref_tmp = v.ref[0] + v.ref[1] + v.ref[2] + "...";
      if (v.alt.length > 4) alt_tmp = v.alt[0] + v.alt[1] + v.alt[2] + "...";
      return "<span style='white-space: nowrap;'>chr<span class='chr'>" + chr_tmp + "</span> : " + v.pos + " <div class='ref-alt'><span class='ref' data-sum='" + v.ref.length + "'>" + ref_tmp + "</span><span class='arrow'></span><span class='alt' data-sum='" + v.alt.length + "'>" + alt_tmp + "<span></div></span>";
    }

    //=============================================================
    //// parse jogo json
    // get ids
    const ext_id_list = (hap_sum, id_name) => {
      let list = [];
      for (const d of hap_sum) {
	list.push({
	  id: d[id_name],
	  count: d.total,
	  pop: [
	    {label: "AFR", count: parseInt(d.AFR_total)},
	    {label: "AMR", count: parseInt(d.AMR_total)},
	    {label: "EAS", count: parseInt(d.EAS_total)},
	    {label: "EUR", count: parseInt(d.EUR_total)},
	    {label: "SAS", count: parseInt(d.SAS_total)}
	  ]
	});
      }
      return list;
    }

    // get variants
    let actg_id2pop = false;
    const ext_variant = (hap_var, id_name, type, type_num, variant) => {
      if (!actg_id2pop) actg_id2pop = new Map(id_list.actg.map(d => [d.id, d.pop]));
      for (const v of hap_var) {
	let id = {};
	for (const d of v[id_name].split(/,/)) {
	  id[d.match(/([a-z]\d{4})$/)[1]] = true;
	}
	let cons = v.snpeff_annotation.replace(/_/g, " ");
	cons = cons.charAt(0).toUpperCase() + cons.slice(1);
	let pop = [
	    {label: "AFR", count: 0},
	    {label: "AMR", count: 0},
	    {label: "EAS", count: 0},
	    {label: "EUR", count: 0},
	    {label: "SAS", count: 0}
	];
	for (const gid of new Set(v.ghapids.split(/,/))) {
	  const g_pop = actg_id2pop.get(gid);
	  if (g_pop) {
	    for (const [i ,p] of g_pop.entries()) {
	      pop[i].count += p.count;
	    }
	  }
	}
	variant.push({
	  type: type,
	  type_num: type_num,
	  chr: v.chr,
	  pos: parseInt(v.pos),
	  ref: v.ref,
	  alt: v.alt,
	  cons: cons,
	  hgvsc: v.snpeff_hgvs_c,
	  hgvsp: v.snpeff_hgvs_p,
	  id: id,
	  count: v.haplotypeid_count,
	  pop: pop
	});
	const truncateText = (str, maxLength = 30) => {
	  return str.length > maxLength ? str.slice(0, maxLength) + "..." : str;
	};
	popup_id2title[v.ref + v.pos + v.alt] = make_var_title(v) + "<br>";
	popup_id2info[v.ref + v.pos + v.alt] = cons + "<br>HGVSc: " + truncateText(v.snpeff_hgvs_c, 30);
	if (v.snpeff_hgvs_p) popup_id2info[v.ref + v.pos + v.alt] += "<br>HGVSp: " + truncateText(v.snpeff_hgvs_p, 30);
      }
      return variant;
    }

    //=============================================================
    //// construct haplotype data
    // check nucleotide by strand
    const chk_strand = (nt, strand) => {
      if (strand == "+") return nt;
      else if (nt == "A" || nt == "a") return "T";
      else if (nt == "C" || nt == "c") return "G";
      else if (nt == "G" || nt == "g") return "C";
      else if (nt == "T" || nt == "t") return "A";
    }

    // ref / alt display characters of a variant (cached on the variant object)
    const var_chars = (v, strand, amino) => {
      const key = amino ? "_chars_amino" : "_chars_nt";
      if (v[key]) return v[key];
      let ref = ".";
      if (v.ref.length == 1) ref = chk_strand(v.ref, strand);
      else if (v.hgvsc.match(/del/) && v.ref.length == 2) ref = chk_strand(v.ref[1], strand);
      if (amino) {
	if (v.hgvsp.match(/p\.[A-Z][a-z]{2}\d+/)) ref = aa[v.hgvsp.match(/([A-Z][a-z]{2})\d+/)[1]];
	else if (v.hgvsp.match(/\*\d+/)) ref = "*";
      }
      let alt = "?";
      if (amino) {
	if (v.hgvsp.match(/\d+[A-Z][a-z]{2}/)) alt = aa[v.hgvsp.match(/\d+([A-Z][a-z]{2})/)[1]];
	else if (v.hgvsp.match(/\d+ins[A-Z]/)) alt = "+";
	else if (v.hgvsp.match(/\d+del/)) alt = "-";
	else if (v.hgvsp.match(/\d+dup/)) alt = "d";
	else if (v.hgvsp.match(/\d+fs/)) alt = "f";
	else if (v.hgvsp.match(/\d+\*/)) alt = "*";
      }
      else if (v.hgvsc.match(/>/)) {
	alt = ">";
	if (v.alt.length == 1) alt = chk_strand(v.alt, strand);
      }
      else if (v.hgvsc.match(/ins/)) alt = "+";
      else if (v.hgvsc.match(/del/)) alt = "-";
      else if (v.hgvsc.match(/dup/)) alt = "d";
      v[key] = {ref: ref, alt: alt, popup_id: v.ref + v.pos.toString() + v.alt};
      return v[key];
    }

    // construct variant array of a haplotype
    const make_var_char = (id, min, max, strand, variant, amino) => {
      // split hap id into level segments: "a0001c0002t0003" -> {a: "a0001", c: "c0002", t: "t0003"}
      let seg = {};
      for (const m of id.matchAll(/[actg]\d{4}/g)) seg[m[0][0]] = m[0];
      let array = [];
      for (const v of variant) {
	if (min <= v.type_num && v.type_num <= max) {
	  const c = var_chars(v, strand, amino);
	  // variant hap id keys always have the variant type letter (e.g. t-variant -> "t0037")
	  if (v.id[seg[v.type]]) array.push({char: c.alt, type: v.type, popup_id: c.popup_id});
	  else array.push({char: c.ref, type: false, popup_id: ""});
	}
      }
      return array;
    }
    
    // construct hierarchical haplotype data (a > c > t > g)
    const construct_data = (d, min, max, total, strand, variant, mode, amino) => {
      const var_data = make_var_char(d.id, min, max, strand, variant, amino);
      let obj = {
	id: d.id,
	mode: mode,
	count: d.count,
	var_data: var_data,
	color: make_freq_color(d.count, total)
      };
      popup_id2title[d.id] = "<span class='hapid'>" + d.id + "</span><br>";
      popup_id2info[d.id] = d.count + " / " + total + make_freq_graph(d.pop, true);
      hapid2var[d.id] = var_data;
      hapid2color[d.id] = obj.color;
      return obj;
    }

    //=============================================================
    //// make DOMs for sort view    
    // clinical significance の無い varitn の TogoVar 情報を追加取得
    const get_additional_tgv = async (popup_id, popup_el) => {
      let [, ref, pos, alt] = popup_id.match(/([A-Z]+)(\d+)([A-Z]+)/);
      if (ref[0] == alt[0]) {
	ref = ref.slice(1);
	alt = alt.slice(1);
	pos++;
      }
      tgv_opt.body = '{"offset":0,"query":{"location":{"chromosome":"' + chr + '","position":' + pos + '}}}'
      const togovar = await fetch(tgv_api, tgv_opt).then(res => res.json());
      let f = true;
      let error = "";
      if (togovar.data) {
	for (const v of togovar.data) {
	  if (v.reference == ref && v.alternate == alt) {
	    if (v.existing_variations) {
	      const rss = v.existing_variations.map(rs => "<a href='" + dbsnp_url + rs + "' target='" + rs + "'>" + rs + "</a>");
	      popup_id2info[popup_id] = "dbSNP: " + rss.join(", ") + "<br>" + popup_id2info[popup_id];
	    }
	    if (v.id) {
	      popup_id2tgv[popup_id] = v.id;
	      popup_id2info[popup_id] = "TogoVar: <a href='" + togovar_url + v.id + "' target='" + v.id + "'>" + v.id + "</a><br>" + popup_id2info[popup_id];
	      f = false;
	      break;
	    }
	  }
	}
      } else if (togovar.error) {
	error = "<span class='c_a'>API error</span><br>";
	f = false;
      }
      if (f) {
	popup_id2tgv[popup_id] = "NF";
	popup_id2info[popup_id] = "TogoVar: <span class='c_c'>Not found</span><br>" + popup_id2info[popup_id];
      }
      if (popup_id_current == popup_id) popup_el.innerHTML = popup_id2title[popup_id] + error + popup_id2info[popup_id];     
    }
    
    // show popup of a variant / haplotype (target_rect: viewport rect of the hovered cell)
    const show_popup = (popup_id, target_rect) => {
	if (!popup_id) return;
	popup_id_current = popup_id;
	const root_el  = this.root.querySelector("main");
	const view_el  = this.root.querySelector("#haplotype_view");
	const scroll_el  = this.root.querySelector("#haplotype_view_scroll");
	const popup_el = this.root.querySelector("#popup");
	const headerHeight = view_el.offsetTop - root_el.offsetTop;
	popup_el.innerHTML = popup_id2title[popup_id] + popup_id2info[popup_id];
	popup_el.classList.remove("hidden");
	const scroll_rect = scroll_el.getBoundingClientRect();
	const target_offset_top = target_rect.top - scroll_rect.top;
	const target_offset_left = target_rect.left - scroll_rect.left;
	const popup_top = parseInt(target_offset_top + headerHeight) + 20;
	const popup_left = parseInt(target_offset_left) + 30;
	const scroll_top = popup_el.offsetHeight + target_offset_top - root_el.scrollTop + 30;
	const scroll_left = popup_el.offsetWidth + target_offset_left - root_el.scrollLeft + 30;
	//console.log([popup_top, popup_left]);
	popup_el.style.top = popup_top + "px";  // popup on the bottom
	popup_el.style.left = popup_left + "px"; // popup on the right
	if (popup_top > 200 && root_el.offsetHeight < scroll_top) {
	  let top = parseInt(target_offset_top - popup_el.offsetHeight) - 20;
	  if (top < 0) top = 10;
	  popup_el.style.top = top + "px"; // popup on the upper
	}
	if (popup_left > 300 && root_el.offsetWidth < scroll_left) {
	  popup_el.style.left = (parseInt(target_offset_left - popup_el.offsetWidth) - 20) + "px"; // popup on the left
	}
	if (!popup_id2tgv[popup_id] && popup_id.match(/[A-Z]+\d+[A-Z]+$/)) {
	  popup_id2tgv[popup_id] = "-";
	  if (! popup_id2flag[popup_id]) {
	    popup_id2flag[popup_id] = true;
	    get_additional_tgv(popup_id, popup_el);
	  }
	}
    };

    // click on a variant / haplotype popup target
    const click_popup = (popup_id) => {
      if (popup_id2tgv[popup_id]) {
	if (popup_id2tgv[popup_id] == "NF") {
	  this.root.querySelector("#popup").innerHTML = popup_id2title[popup_id] + popup_id2info[popup_id];
	} else if (popup_id2tgv[popup_id].match(/^tgv/)) {
	  window.open(togovar_url + popup_id2tgv[popup_id], popup_id2tgv[popup_id]);
	}
      }
    };

    // sort same level haplotype (id)
    const sort_hapid = (mode, id) => {
      let list = id_list[mode];
      let hapid = [];
      const target = id ? hapid2var[id] : false;
      for (const cmp of list) {
	let match = 0;
	if (target) {
	  const cmp_var = hapid2var[cmp.id];
	  for (let i = 0; i < cmp_var.length; i++) {
	    if (cmp_var[i].type == target[i].type) match++;
	  }
	}
	hapid.push({
	  id : cmp.id,
	  match: match
	})
      }
      if (id) return hapid.sort((a, b) => b.match - a.match);
      return hapid;
    }

    //=============================================================
    //// canvas view: everything in the viewer is drawn on a viewport-sized canvas
    //
    // layout (content coordinates at scale 1, px)
    const FONT_SIZE = 16;
    const FONT = FONT_SIZE + "px 'Courier New', monospace";
    const FONT_BOLD = "bold " + FONT;
    const LETTER_SPACING = 6;  // column gap (.c_seq letter-spacing)
    const ROW_H = 23;          // haplotype row height
    const PAD_L = 20;          // ul padding-left
    const BTN_W = 16;          // sort button
    const FREQ_SQ_MR = 8;      // margin-right of the frequency square
    const FREQ_Y = 4;          // variant frequency row
    const FREQ_H = 20;
    const REGION_Y = FREQ_Y + FREQ_H + 10; // region level row
    const REGION_H = 18;
    const ROWS_Y = REGION_Y + REGION_H + 12; // first haplotype row
    const PAD_B = 20;
    const SORT_DURATION = 500; // ms
    const MIN_TEXT_PX = 5;     // do not draw characters smaller than this (screen px)
    const TYPE_COLOR = {a: "#117D00", c: "#3497E3", t: "#F75445", g: "#EB9100"};
    const REGION_COLOR = {a: "#C9DE8E", c: "#ABECED", t: "#FCCCCC", g: "#FEE487"};
    const HL_FILL = "rgb(255 255 0 / 0.5)";
    const HL_STROKE = "#ffb20d";
    const sort_button_img = new Image();
    sort_button_img.src = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAwAAAATCAIAAAArl3v+AAAACXBIWXMAABYlAAAWJQFJUiTwAAAA3UlEQVQokX3SMQ6DMAwFUDcdk5092eEArJCzwMoBkFhYIh+AI7Cwk5ljwMTEnAO4olRpKW3+ksh6ciQ7QM9M0+Scoz/Z0TiOWZbVdf2bEN3zPG/bFgDWdd22LU1TuIQlSRJF0VG21hpjLgaYEKJpGs55wDEAUEohYsCx4wg75m8Bxz66/nW3fVbnLMtSFIUvlWXJ4JJhGHxJSqm1/kbGGGutF4gohDg99yk4513XHXN+d/oSiOg38UJXoZQ6zSksAOAex3Hf9wGxd9JaSykDYg8ROeeqqprn+eePI6IH/fHDFR20o4MAAAAASUVORK5CYII=";

    let view = {
      level: false,         // current level
      list: [],             // [{id: hapid}, ...] in display order
      sortable: true,       // show sort buttons (false in search mode)
      highlight: new Set(), // highlighted hap ids
      cols: [],             // columns (variants) of the current level: var_freq var_data
      hl_cols: new Set(),   // highlighted column indices (highlight positions)
      id_len: 5,            // hap id length of the current level
      scale: 1,
      anim: null,           // sort animation {from: [old row index], start: time}
      raf: 0
    };
    const bold_ids = new Set(); // popup ids with clinical significance
    let level2cols = {};        // level -> columns
    let char_w = 0;             // character width of FONT

    const measure_char = () => {
      const ctx = document.createElement("canvas").getContext("2d");
      ctx.font = FONT;
      char_w = ctx.measureText("A").width;
    };
    const pitch = () => char_w + LETTER_SPACING;
    const freq_sq_x = () => PAD_L + BTN_W;
    const id_x = () => freq_sq_x() + 2 * char_w + FREQ_SQ_MR;
    const seq_x0 = () => id_x() + (view.id_len + 2) * char_w;     // "<id>: " then sequence
    const col_x = (i) => seq_x0() + i * pitch();
    const content_w = () => seq_x0() + view.cols.length * pitch() + PAD_L;
    const content_h = (n = view.list.length) => ROWS_Y + n * ROW_H + PAD_B;

    // rounded rectangle path (ctx.roundRect is not available on older browsers)
    const rrect = (ctx, x, y, w, h, r) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    };

    const col_range = (x0, x1) => {
      const n = view.cols.length;
      const p = pitch();
      const c0 = Math.max(Math.floor((x0 - seq_x0() - LETTER_SPACING / 2) / p), 0);
      const c1 = Math.min(Math.ceil((x1 - seq_x0() + LETTER_SPACING / 2) / p), n - 1);
      return [c0, c1];
    };

    // y of each displayed row (interpolated while sorting)
    const row_positions = () => {
      const n = view.list.length;
      let t = 1;
      if (view.anim) {
	t = Math.min((performance.now() - view.anim.start) / SORT_DURATION, 1);
	t = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; // ease-in-out
      }
      let pos = new Array(n);
      for (let i = 0; i < n; i++) {
	const from = view.anim ? view.anim.from[i] : i;
	pos[i] = ROWS_Y + (from + (i - from) * t) * ROW_H;
      }
      return pos;
    };

    // draw content area [x0, x1] x [y0, y1] (content coordinates); ctx transform is set by the caller
    const draw_content = (ctx, x0, y0, x1, y1, text) => {
      const cols = view.cols;
      const p = pitch();
      const [c0, c1] = col_range(x0, x1);
      const n_rows = view.list.length;
      const rows_bottom = ROWS_Y + n_rows * ROW_H;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      // variant frequency row
      if (FREQ_Y <= y1 && FREQ_Y + FREQ_H >= y0) {
	for (let i = c0; i <= c1; i++) {
	  ctx.fillStyle = cols[i].color;
	  rrect(ctx, col_x(i) - LETTER_SPACING / 2, FREQ_Y, p, FREQ_H, 5);
	  ctx.fill();
	}
      }
      // region level row
      if (REGION_Y <= y1 && REGION_Y + REGION_H >= y0) {
	for (let i = c0; i <= c1; i++) {
	  ctx.fillStyle = REGION_COLOR[cols[i].level.slice(-1)];
	  ctx.fillRect(col_x(i) - LETTER_SPACING / 2, REGION_Y, p + 0.5, REGION_H);
	}
      }
      // highlighted positions (vertical bars behind the rows)
      for (const i of view.hl_cols) {
	if (i < c0 || i > c1) continue;
	const x = col_x(i) - LETTER_SPACING / 2;
	const top = REGION_Y + REGION_H;
	const h = rows_bottom + 10 - top;
	ctx.fillStyle = HL_FILL;
	ctx.fillRect(x, top, p, h);
	ctx.strokeStyle = HL_STROKE;
	ctx.lineWidth = 1;
	ctx.strokeRect(x + 0.5, top + 0.5, p - 1, h - 1);
      }
      // haplotype rows
      const pos = row_positions();
      const sq_x = freq_sq_x();
      const hid_x = id_x();
      const sx0 = seq_x0();
      const seq_w = cols.length * p;
      for (let r = 0; r < n_rows; r++) {
	const y = pos[r];
	if (y > y1 || y + ROW_H < y0) continue;
	const hapid = view.list[r].id;
	const vars = hapid2var[hapid];
	const yc = y + ROW_H / 2 + 1;
	// sort button
	if (view.sortable && sort_button_img.complete && x0 < PAD_L + BTN_W) {
	  ctx.save();
	  ctx.translate(PAD_L + BTN_W / 2, y + ROW_H / 2);
	  ctx.rotate(-Math.PI / 2);
	  ctx.drawImage(sort_button_img, -BTN_W / 2 + 2, -BTN_W / 2 + 2, 8, 8 * 19 / 12);
	  ctx.restore();
	}
	// frequency square & id
	ctx.fillStyle = hapid2color[hapid];
	rrect(ctx, sq_x, y + 2.5, 2 * char_w, ROW_H - 5, 5);
	ctx.fill();
	if (text) {
	  ctx.font = FONT_BOLD;
	  ctx.fillStyle = "#0d6efd";
	  ctx.fillText(hapid, hid_x, yc);
	  ctx.font = FONT;
	  ctx.fillStyle = "#000000";
	  ctx.fillText(":", hid_x + view.id_len * char_w, yc);
	}
	// highlighted id
	if (view.highlight.has(hapid)) {
	  ctx.fillStyle = HL_FILL;
	  rrect(ctx, sx0 - 10, y + 1.5, seq_w - LETTER_SPACING + 15, ROW_H - 3, 5);
	  ctx.fill();
	  ctx.strokeStyle = HL_STROKE;
	  ctx.lineWidth = 1;
	  ctx.stroke();
	}
	// variant backgrounds
	for (let i = c0; i <= c1; i++) {
	  const d = vars[i];
	  if (!d.type) continue;
	  ctx.fillStyle = TYPE_COLOR[d.type];
	  ctx.fillRect(col_x(i) - LETTER_SPACING / 2, y + 1.5, p, ROW_H - 3);
	}
	// characters
	if (text) {
	  let font = FONT;
	  ctx.font = font;
	  for (let i = c0; i <= c1; i++) {
	    const d = vars[i];
	    if (!d.char) continue;
	    const f = d.type && bold_ids.has(d.popup_id) ? FONT_BOLD : FONT;
	    if (f != font) {
	      font = f;
	      ctx.font = font;
	    }
	    ctx.fillStyle = d.type ? "#ffffff" : "#000000";
	    ctx.fillText(d.char, col_x(i), yc);
	  }
	}
      }
    };

    const scroll_el = () => this.root.querySelector("#haplotype_view_scroll");

    // size of the scrollable area (= whole content at the current scale)
    const update_size = () => {
      const el = this.root.querySelector("#haplotype_view");
      if (!el) return;
      el.style.width = (content_w() * view.scale) + "px";
      el.style.height = (content_h() * view.scale) + "px";
    };

    const draw_view = () => {
      view.raf = 0;
      const sc = scroll_el();
      const canvas = this.root.querySelector("#haplotype_canvas");
      if (!sc || !canvas || !sc.clientWidth || !view.level) return;
      const s = view.scale;
      const css_w = Math.max(Math.min(sc.clientWidth, content_w() * s), 1);
      const css_h = Math.max(Math.min(sc.clientHeight, content_h() * s), 1);
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(css_w * dpr);
      const h = Math.round(css_h * dpr);
      if (canvas.width != w || canvas.height != h) {
	canvas.width = w;
	canvas.height = h;
	canvas.style.width = css_w + "px";
	canvas.style.height = css_h + "px";
      }
      const ctx = canvas.getContext("2d");
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.setTransform(dpr * s, 0, 0, dpr * s, -sc.scrollLeft * dpr, -sc.scrollTop * dpr);
      const x0 = sc.scrollLeft / s;
      const y0 = sc.scrollTop / s;
      draw_content(ctx, x0, y0, x0 + css_w / s, y0 + css_h / s, FONT_SIZE * s >= MIN_TEXT_PX);
      if (view.anim) {
	if (performance.now() - view.anim.start >= SORT_DURATION) view.anim = null;
	schedule_draw();
      }
    };

    const schedule_draw = () => {
      if (!view.raf) view.raf = requestAnimationFrame(draw_view);
    };

    const set_scale = (s) => {
      view.scale = s;
      update_size();
      draw_view();
    };

    // object under the mouse: {kind: "sort" | "hapid" | "popup", id, rect (viewport)}
    const hit_test = (e) => {
      const sc = scroll_el();
      const canvas_rect = this.root.querySelector("#haplotype_canvas").getBoundingClientRect();
      const s = view.scale;
      const x = (sc.scrollLeft + e.clientX - canvas_rect.left) / s;
      const y = (sc.scrollTop + e.clientY - canvas_rect.top) / s;
      const to_rect = (cx, cy) => ({left: canvas_rect.left + cx * s - sc.scrollLeft, top: canvas_rect.top + cy * s - sc.scrollTop});
      const p = pitch();
      const col = Math.floor((x - seq_x0() + LETTER_SPACING / 2) / p);
      const in_col = col >= 0 && col < view.cols.length;
      if (y >= FREQ_Y && y < FREQ_Y + FREQ_H) {
	if (in_col) return {kind: "popup", id: view.cols[col].popup_id, rect: to_rect(col_x(col) - LETTER_SPACING / 2, FREQ_Y)};
	return null;
      }
      if (view.anim || y < ROWS_Y) return null;
      const r = Math.floor((y - ROWS_Y) / ROW_H);
      if (r < 0 || r >= view.list.length) return null;
      const hapid = view.list[r].id;
      const row_y = ROWS_Y + r * ROW_H;
      if (x >= PAD_L && x < PAD_L + BTN_W) return view.sortable ? {kind: "sort", id: hapid} : null;
      if (x >= freq_sq_x() && x < freq_sq_x() + 2 * char_w) return {kind: "popup", id: hapid, rect: to_rect(freq_sq_x(), row_y + 2.5)};
      if (x >= id_x() && x < id_x() + view.id_len * char_w) return {kind: "hapid", id: hapid};
      if (in_col) {
	const d = hapid2var[hapid][col];
	if (d.type) return {kind: "popup", id: d.popup_id, rect: to_rect(col_x(col), row_y + 1.5)};
      }
      return null;
    };

    // highlighted columns from "Highlight positions" (pos or pos-ref-alt)
    const update_hl_cols = () => {
      view.hl_cols = new Set();
      const input = this.root.querySelector("#highlight_positions");
      if (!input) return;
      input.value.trim().split(/[\s\,]+/).forEach(pos => {
	if (pos.match(/^\d+$/)) {
	  view.cols.forEach((c, i) => {
	    if (c.pos == pos) view.hl_cols.add(i);
	  });
	} else if (pos.match(/\d-/)) {
	  const tmp = pos.split(/-/);
	  const id = tmp[1] + tmp[0] + tmp[2] + "_f";
	  view.cols.forEach((c, i) => {
	    if (c.popup_id == id) view.hl_cols.add(i);
	  });
	}
      });
    };

    // sort same level haplotype (viewer)
    const sort_li = (list, id, remove_button) => {
      const mode = chk_mode();
      if (view.level != mode) {
	view.level = mode;
	view.cols = level2cols[mode] || [];
	view.id_len = level_list.find(d => d.level == mode)?.space.length ?? 5;
	update_hl_cols();
      }
      view.list = list;
      view.sortable = !remove_button;
      view.anim = null;
      update_size();
      draw_view();
    }

    // sort animation: rows slide from the old position to the new one
    const sort_animation = (list) => {
      const old_index = new Map(view.list.map((d, i) => [d.id, i]));
      const from = list.map((d, i) => old_index.get(d.id) ?? i);
      view.list = list;
      view.anim = {from: from, start: performance.now()};
      schedule_draw();
    }

    // download the whole viewer (including the area outside the viewport) as a PNG image
    const download_image = async () => {
      const msg = this.root.querySelector("#download_msg");
      const button = this.root.querySelector("#download_png");
      if (!view.level || button.disabled) return;
      button.disabled = true;
      msg.textContent = "generating...";
      await new Promise(res => setTimeout(res, 20)); // let the message be painted
      const w = content_w();
      const h = content_h();
      // 2x resolution, reduced only when exceeding canvas size limits: 32767 px per side, ~268M px area (Chrome)
      let ratio = Math.min(2, 32000 / w, 32000 / h, Math.sqrt(2.5e8 / (w * h)));
      let blob = null;
      for (let i = 0; i < 4 && !blob; i++, ratio /= 2) {
	const canvas = document.createElement("canvas");
	canvas.width = Math.max(Math.floor(w * ratio), 1);
	canvas.height = Math.max(Math.floor(h * ratio), 1);
	const ctx = canvas.getContext("2d");
	if (!ctx) continue;
	ctx.fillStyle = "#ffffff";
	ctx.fillRect(0, 0, canvas.width, canvas.height);
	ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
	const anim = view.anim;
	view.anim = null;
	draw_content(ctx, 0, 0, w, h, true);
	view.anim = anim;
	blob = await new Promise(res => canvas.toBlob(res, "image/png"));
	canvas.width = canvas.height = 0; // release memory
      }
      button.disabled = false;
      if (!blob) {
	msg.textContent = "failed (image too large)";
	return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = (stanza_title || symbol || "haplotype") + "_" + view.level + ".png";
      this.root.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      msg.textContent = "";
    };

    const add_var_freq  = (min, max, level, v, total, var_freq) => {
      for (let i = min; i <= max; i++) {
	var_freq[i].var_data.push({
	  count: v.count,
	  color: make_freq_color(v.count, total),
	  popup_id: v.ref + v.pos + v.alt + "_f",
	  level: level,
	  pos: v.pos
	})
      }
    }

    //=============================================================						   
    //// Event listener
    //
    // attribute change event
    const observer = new MutationObserver((mutations) => {
      mutations.forEach(m => {
	if (m.attributeName == "set_search_ids") {
	  this.root.querySelector("#search_ids").value = m.target.getAttribute("set_search_ids");
	}
	if (m.attributeName == "set_level") {
	  const level = m.target.getAttribute("set_level");
	  showLevel(level);
	}
	if (m.attributeName == "set_highlight_ids") {
	  this.root.querySelector("#highlight_ids").value = m.target.getAttribute("set_highlight_ids");
	}
	if (m.attributeName == "set_highlight_positions") {
	  this.root.querySelector("#highlight_positions").value = m.target.getAttribute("set_highlight_positions");
	}
      });
      searchIds(true);
      highlightVar();
    });
    
    const addInitEventListener = () => {
      // Viewer events (canvas: hit test by coordinates)
      const canvas = this.root.querySelector("#haplotype_canvas");
      const popup_div = this.root.querySelector("#popup");
      canvas.addEventListener("mousemove", (e) => {
	const hit = hit_test(e);
	canvas.style.cursor = hit && (hit.kind != "popup" || !hit.id.endsWith("_f")) ? "pointer" : "";
	if (hit?.kind == "popup" && (hit.id != popup_id_current || popup_div.classList.contains("hidden"))) {
	  show_popup(hit.id, hit.rect);
	}
      });
      canvas.addEventListener("click", (e) => {
	const hit = hit_test(e);
	if (!hit) return;
	if (hit.kind == "sort") {
	  const mode = this.root.querySelector("input:checked[name=mode]").value;
	  sort_animation(sort_hapid(mode, hit.id));
	} else if (hit.kind == "hapid") {
	  window.open("https://jogo.csml.org/haplotype_detail?regionname=" + region + "&hapid=" + hit.id);
	} else if (hit.kind == "popup") {
	  click_popup(hit.id);
	}
      });
      // Redraw on scroll / resize
      scroll_el().addEventListener("scroll", schedule_draw, {passive: true});
      if (this._jogoHapWindowListener) window.removeEventListener("resize", this._jogoHapWindowListener);
      this._jogoHapWindowListener = schedule_draw;
      window.addEventListener("resize", schedule_draw);
      this._jogoHapResizeObserver?.disconnect();
      this._jogoHapResizeObserver = new ResizeObserver(schedule_draw); // e.g. parent display: none -> block
      this._jogoHapResizeObserver.observe(scroll_el());
      // Download image
      this.root.querySelector("#download_png").addEventListener("click", (e) => {
	e.preventDefault();
	download_image();
      });
      // Add click event
      this.root.querySelectorAll(".show_level").forEach(el => {
	el.addEventListener("click", e => {
	  showLevel(e.currentTarget.getAttribute("level"));
	  this.root.querySelector("#popup").classList.add("hidden");
	});
      });
      // Change ids & highlight textbox event
      this.root.querySelector("#search_ids").addEventListener("change", () => {
	searchIds(true);
      });
      this.root.querySelector("#highlight_ids").addEventListener("change", () => {
	searchIds(true);
      });
      this.root.querySelector("#highlight_positions").addEventListener("change", () => {
	highlightVar();
      });
      // Show || hide control div
      this.root.querySelector("#ctrl_show_hide").addEventListener("click", (e) => {
	if (e.target.classList.contains("ctrl_hide_button")) {
	  e.target.classList.remove("ctrl_hide_button");
	  e.target.classList.add("ctrl_show_button");
	  this.root.querySelector("#ctrl_div").classList.add("hidden");
	  this.root.querySelector("#haplotype_view_scroll").classList.remove("scroll_height_ctrl_show");
	  this.root.querySelector("#haplotype_view_scroll").classList.add("scroll_height_ctrl_hide");
	} else {
	  e.target.classList.add("ctrl_hide_button");
	  e.target.classList.remove("ctrl_show_button");
	  this.root.querySelector("#ctrl_div").classList.remove("hidden");
	  this.root.querySelector("#haplotype_view_scroll").classList.add("scroll_height_ctrl_show");
	  this.root.querySelector("#haplotype_view_scroll").classList.remove("scroll_height_ctrl_hide");
	}
      });
      //Popup hidden event
      this.root.querySelector("#popup").addEventListener("mouseleave", (e) => {
	e.target.classList.add("hidden");
	popup_id_current = false;
      });
      // Scale change event
      const scale_button = this.root.querySelector("#scale_button");
      const haplotype_div = this.root.querySelector("#haplotype_view");
      const main_div = this.root.querySelector("#main");
      let min_scale = 0.5;
      let button_flag = false;
      let mv_width;
      let button_left;
      let button_width;
      let scroll_width;
      const reSetMinScale = () => {
	const view_width = this.root.querySelector("#haplotype_view_scroll").getBoundingClientRect().width;
	const new_scroll_width = content_w();
	if (new_scroll_width > scroll_width) scroll_width = new_scroll_width;
	min_scale = view_width / scroll_width;
	if (min_scale > 0.5) min_scale = 0.5;
	if (haplotype_div.scale < 1) {
	  if (haplotype_div.scale < min_scale) haplotype_div.scale = min_scale;
	  button_left = mv_width * (scale - min_scale) / (1 - min_scale);
	  scale_button.style.left = button_left + "px";
	  set_scale(scale);
	}
      };
      scale_button.addEventListener("mousedown", e => {
	button_flag = true;
      });
      main_div.addEventListener("mousemove", e => {
	if (button_flag) {
	  const button_bg_left = this.root.querySelector("#scale_button_bg").getBoundingClientRect().left;
	  button_left = e.clientX - (button_bg_left + 1) - button_width / 2;
	  if (button_left <= 0) button_left = 0;
	  else if (button_left >= mv_width) button_left = mv_width;
	  scale_button.style.left = button_left + "px";
	}
      });
      main_div.addEventListener("mouseup", e => {
	button_flag = false;
	if (button_left >= 0 && button_left <= mv_width) {
	  scale = (mv_width / (1 - min_scale) - (mv_width - button_left)) / (mv_width / (1 - min_scale));
	  haplotype_div.scale = scale;
	  set_scale(scale);
	  //	this.root.querySelector("#haplotype_view_scroll").style.height = haplotype_div.getBoundingClientRect().height;
	}
      });
      main_div.addEventListener("click", reSetMinScale);
      // JoGo サイトでは 親要素の display が none で描画されるので、最初に描画されたときにセット
      // ついでにここで initalize code
      let setScaleButtton = setInterval(() => {
	const scroll_div_rect = this.root.querySelector("#haplotype_view_scroll").getBoundingClientRect();
	if (scroll_div_rect.width) {
	  const view_width = scroll_div_rect.width;
	  const button_bg_rect = this.root.querySelector("#scale_button_bg").getBoundingClientRect();
	  const button_bg_width = button_bg_rect.width; // style.scss
	  button_width = this.root.querySelector("#scale_button").getBoundingClientRect().width; // style.scss
	  mv_width = button_bg_width - button_width - 6;
	  button_left = mv_width;
	  scale_button.style.left = button_left + "px";
	  //=============================================================
	  // set init ids & highlight
	  if (init_search_ids || init_level || init_highlight_ids || init_highlight_positions) {
	    // 優先順位
	    if      (init_level)                                          showLevel(init_level);
	    else if (init_search_ids?.match(/a/) && init_search_ids?.match(/g/)) showLevel("actg");
	    else if (init_search_ids?.match(/a/) && init_search_ids?.match(/t/)) showLevel("act");
	    else if (init_search_ids?.match(/a/) && init_search_ids?.match(/c/)) showLevel("ac");
	    else if (init_search_ids?.match(/a/))                         showLevel("a");
	    else if (init_search_ids?.match(/c/))                         showLevel("c");
	    else if (init_search_ids?.match(/t/))                         showLevel("t");
	    else if (init_search_ids?.match(/g/))                         showLevel("g");
	    if (init_search_ids) this.root.querySelector("#search_ids").value = init_search_ids;
	    if (init_highlight_ids) this.root.querySelector("#highlight_ids").value = init_highlight_ids;
	    if (init_highlight_positions) this.root.querySelector("#highlight_positions").value = init_highlight_positions;
	    if (init_search_ids || init_highlight_ids || init_highlight_positions) {
	      searchIds(true);
	    }
	    observer.observe(this.root.getRootNode().host, {attributes: true});
	  }
	  scroll_width = content_w();
	  min_scale = view_width / scroll_width;
	  if (min_scale > 0.5) min_scale = 0.5;
	  clearInterval(setScaleButtton);
	  //=============================================================
	  // set main overflow
	  this.root.querySelectorAll("main")[0].style.overflow = "visible";
	}
      }, 10);
    }

    //=============================================================
    ////// Change display (level, search, highlight)
    //
    // Change mode event (amino acid, coding, transcript, genebody)
    const showLevel = (level) => {
      if (!level && this.level) level = this.level;
      if (!this.root.querySelector("#r_" + level)) return;
      if (this.root.querySelector("#r_" + level).disabled != true) {
	this.root.querySelector("#r_" + level).checked = true;
	const mode = this.root.querySelector("input:checked[name=mode]").value;
	const list = sort_hapid(mode, false);
	highlightIds(mode);
	sort_li(list, false);
	enableHighlight(true);
	searchIds(false);
      }
    };
    // search
    const chk_mode = () => {
      let mode = "a";
      if      (this.root.querySelector("#r_c")?.checked)    mode = "c";
      else if (this.root.querySelector("#r_t")?.checked)    mode = "t";
      else if (this.root.querySelector("#r_g")?.checked)    mode = "g";
      else if (this.root.querySelector("#r_ac")?.checked)   mode = "ac";
      else if (this.root.querySelector("#r_act")?.checked)  mode = "act";
      else if (this.root.querySelector("#r_actg")?.checked) mode = "actg";
      return mode;
    };
    
    const parse_ids = (string, mode) => {
      let ids = [];
      string.trim().split(/[\s\,]+/).forEach(d => {
	if (d.match(/a\d{4}/)) {
	  if (d.match(/a\d{4}(?::c\d{4}(?::t\d{4}(?::g\d{4})?)?)?/)) {
	    let id = d.replace(/:/g, "");
	    if (this.root.querySelector("#r_a").checked) id = id.replace(/c.+/, "");
	    else if (this.root.querySelector("#r_c").checked) id = id.replace(/t.+/, "");
	    else if (this.root.querySelector("#r_t").checked) id = id.replace(/g.+/, "");
	    ids.push(id);
	  }
	} else if (d.match(/^[actg]0*[1-9]/)) {
	  if (d.match(/[actg]\d+(?:[ctg]\d+(?:[tg]\d+(?:g\d+)?)?)?/)) {
	    const parts = d.match(/([actg])(\d+)(?:([ctg])(\d+)(?:([tg])(\d+)(?:(g)(\d+))?)?)?/);
	    let id = parts[1] + parts[2].toString().padStart(4, "0");
	    if (parts[4]) id += parts[3] + parts[4].toString().padStart(4, "0");
	    if (parts[6]) id += parts[5] + parts[6].toString().padStart(4, "0");
	    if (parts[8]) id += parts[7] + parts[8].toString().padStart(4, "0");
	    ids.push(id);
  	  }
	}
      });
      
      if (ids.length === 0) return [];
     
      let new_ids = [];
      ids.forEach(id => {
	id_list.actg.forEach(d => {
	  if (d.id.includes(id)) {
	    if      (mode == "a") new_ids.push(d.id.replace(/c.+/, ""));                      // "a0001"
	    else if (mode == "c") new_ids.push(d.id.replace(/t.+/, "").replace(/^.*c/, "c")); // "c0001"
	    else if (mode == "t") new_ids.push(d.id.replace(/g.+/, "").replace(/^.*t/, "t")); // "t0001"
	    else if (mode == "g") new_ids.push(d.id.replace(/^.*g/, "g"));                    // "g0001"
	    else if (mode == "ac") new_ids.push(d.id.replace(/t.+/, ""));                     // "a0001c0001"
	    else if (mode == "act") new_ids.push(d.id.replace(/g.+/, ""));                    // "a0001c0001t0001"
	    else new_ids.push(d.id);                                                          // "a0001c0001t0001g0001"
	  }
	});
      });
      return new_ids;
    };
    const highlightIds = (mode) => {
      let highlight_ids = parse_ids(this.root.querySelector("#highlight_ids")?.value, mode);
      highlight_ids = [...new Set(highlight_ids.filter(d => d !== ""))];
      //console.log(highlight_ids);
      view.highlight = new Set();
      if (highlight_ids.length) {
	for (const d of id_list[mode]) {
	  if (highlight_ids.some(id => d.id.includes(id))) view.highlight.add(d.id);
	}
      }
      schedule_draw();
    };
    const searchIds = (changed_flag) => {
      const mode = chk_mode();
      highlightIds(mode);
      let search_ids = parse_ids(this.root.querySelector("#search_ids")?.value, mode);
      if (search_ids.length === 0) {       // reset (show all)
	if (changed_flag) showLevel(mode);
        else highlightVar();
	return false;
      }
      search_ids = [...new Set(search_ids.filter(d => d !== ""))];
      let id2weight = {};
      [...search_ids].reverse().forEach((id, i) => {
	id2weight[id] = i * 100000;
      });
      //console.log(search_ids);
      let list = [];
      let count = 10000;
      id_list[mode].forEach(d => {
	// check matched ID
	const hapid = d.id;
	let display_flag = false;
	let weight;
	for (const id of search_ids) {
	  if (hapid.includes(id)) {
	    display_flag = true;
	    weight = id2weight[id] + count--;
	    break;
	  }
	}
	if (display_flag) {
	  list.push({
	    id: hapid,
	    weight: weight
	  });
	}
      });
      list.sort((a,b) => {
	return b.weight - a.weight;
      });
      //console.log(list);
      sort_li(list, false, true);
      highlightVar();
    };

    // highlight
    const highlightVar = () => {
      update_hl_cols();
      schedule_draw();
    };
    const enableHighlight = (flag) => {
      if (flag) this.root.querySelector("#highlight_positions").disabled = false;
      else this.root.querySelector("#highlight_positions").disabled = true;
    };
    
    //=============================================================
    ////// main
    //
    // render loding icon
    this.renderTemplate(
      {
        template: 'loading.html.hbs',
        parameters: {
        }
      }
    );
    
    // get clinical significance from TogoVar
    const getClinSig = async (hgncid) => {
      let clin_sig = {};
      tgv_opt.body = tgv_bdy.replace(/#hgncid/, hgncid);
      const togovar = await fetch(tgv_api + "?formatter=jogo", tgv_opt).then(res => res.json());
      if (togovar.data.length > 0) {
	for (const d of togovar.data) {
	  clin_sig[d.reference + d.position + d.alternate] = d;
	}
      }
      return clin_sig;
    };
    
    // 非同期処理
    //-------------------------------------------------------------
    // 1) ２つの fetch を同時にスタート
    //    JoGo でのデータ取得
    //    TogoID での HGNC ID 取得
    //-------------------------------------------------------------
    const togoidPromise = fetch(togoid_api).then(res => res.json());
    const jogoPromise   = fetch(jogo_api).then(res => res.json());
    
    //-------------------------------------------------------------
    // 2) togoid の応答が来たらすぐ togovar api からのデータ取得 (getClinSig) を始める
    //    （jogoPromise とは並列で進行）
    //-------------------------------------------------------------
    const firstClinSigPromise = (async () => {
      try {
	if (!hgncid) {
	  const togoidJson = await togoidPromise;
	  hgncid = togoidJson?.results?.[0];
	  if (!hgncid) return { hgncid: null, clin_sig: {} };      // 失敗時のフォールバック
	}
	const sig = await getClinSig(hgncid);
	return { hgncid, clin_sig: sig };
      } catch (e) {
	console.warn("firstClinSigPromise failed:", e);
	return { hgncid: null, clin_sig: {} };
      }
    })();

    //-------------------------------------------------------------
    // 3) jogo の取得完了を待って、すぐにデータ構築とレンダリング開始（clin_sig は待たない）
    //-------------------------------------------------------------
    const jogo_json = await jogoPromise;

    const chr    = jogo_json.maneinfo.chr.replace(/^chr/, "");
    const strand = jogo_json.maneinfo.strand;
    const region = jogo_json.maneinfo.regionname5000;
    let variant = [];
    let var_freq = [];
    let haplotype = [];
    let scale = 1;

    // base info for level data construction
    let level_list = [
      {level: "a",    min: 0, max: 0, v_max: 3, amino: true,  space: "     "},
      {level: "ac",   min: 0, max: 1, v_max: 3, amino: false, space: "          "},
      {level: "act",  min: 0, max: 2, v_max: 3, amino: false, space: "               "},
      {level: "actg", min: 0, max: 3, v_max: 3, amino: false, space: "                    "},
      {level: "c",    min: 1, max: 1, v_max: 4, amino: false, space: "     "},
      {level: "t",    min: 2, max: 2, v_max: 5, amino: false, space: "     "},
      {level: "g",    min: 3, max: 3, v_max: 6, amino: false, space: "     "}
    ];

    // get id list
    level_list.forEach(d => {
      id_list[d.level] = ext_id_list(jogo_json[d.level + "haplotypesummary"], d.level + "hapid");
    });
    const total = id_list.a.reduce((a, c) => a + c.count, 0);
   // console.log(level_list);

    // construct variant data
    level_list.forEach(d => {
      if (d.level.length == 1) variant = ext_variant(jogo_json[d.level + "variants"], d.level + "hapids", d.level, d.max, variant);
    });
    // sort variants arong the gene strand
    if (strand == "+") {
      variant = variant.sort((a,b) => a.pos - b.pos);
    } else {
      variant = variant.sort((a,b) => b.pos - a.pos);
    }
    
    // construct variant frequency data
    level_list.forEach((d, i) => {
      var_freq[i] = {level: d.level, space: d.space, var_data: []};
    });
    for (const v of variant) {
      level_list.forEach((d, i) => {
	if (v.type == d.level.slice(-1)) add_var_freq(i, d.v_max, d.level, v, total, var_freq);
      });
      popup_id2title[v.ref + v.pos + v.alt + "_f"] = make_var_title(v) + "<br>";
      popup_id2info[v.ref + v.pos + v.alt + "_f"] = v.count + " / " + total + make_freq_graph(v.pop, false);
    }
    
    // construct hap data
    level_list.forEach((d, i) => {
      haplotype[i] = {id: d.level, hap: []};
      for (const dat of id_list[d.level]) {
	haplotype[i].hap.push(construct_data(dat, d.min, d.max, total, strand, variant, d.level, d.amino));
      }
    });
    //console.log(haplotype);
    //console.log(popup_id2info);
    //console.log(hapid2var);
    
    // columns of each level (for the canvas view)
    var_freq.forEach(d => {
      level2cols[d.level] = d.var_data;
    });
    measure_char();

    // render explorer
    this.renderTemplate(
      {
        template: 'stanza.html.hbs',
        parameters: {
	  title: stanza_title,
	  // haplotype rows, frequency / region rows are drawn on the canvas
        }
      }
    );
    
    addInitEventListener();

    //-------------------------------------------------------------
    // 4) clin_sig 側の取得完了を待ってから、必要なら ID 突き合わせ＆再取得 → 追加描画
    //-------------------------------------------------------------
    try {
      const { hgncid: fromTogoid, clin_sig: sig0 } = await firstClinSigPromise;
      // jogo 側の HGNC ID
      const hgncid_jogo = jogo_json?.maneinfo?.hgncid;
      const asInt = v => (v == null || v === "" ? NaN : parseInt(v, 10));
      
      let finalClinSig = sig0;
      
      // 突き合わせ：食い違えば jogo 側の HGNC ID で取り直し
      if (!Number.isNaN(asInt(hgncid_jogo)) && !Number.isNaN(asInt(fromTogoid)) &&
          asInt(hgncid_jogo) !== asInt(fromTogoid)) {
	try {
          finalClinSig = await getClinSig(hgncid_jogo);
	} catch (e) {
          console.warn("getClinSig(hgncid_jogo) failed:", e);
	}
      }

      // clin_sig で追加レンダリング
      const clin_sig = finalClinSig || {};
      // add clinical significance to variant data
      for (const [i, v] of variant.entries()) {
	const popup_id =  v.ref + v.pos + v.alt;
	if (clin_sig[popup_id]) {
	  const tgv = clin_sig[popup_id];
	  bold_ids.add(popup_id);
	  let sigs = [];
	  tgv.significance.forEach(d => {
	    const sig_ico = " <span class='clinical-significance' data-sign='" + d.interpretations[0] + "'></span> ";
	    //let mgend_ico = "";
	    //if (d.source == "mgend") mgend_ico = " <span class='icon' data-remains='1' data-mgend='true'></span> ";
	    for (const c of d.conditions) {
	      //sigs.push(sig_ico + c.name + mgend_ico);
	      sigs.push(sig_ico + c.name);
	    }
	  })
	  const uniq = Array.from(new Set(sigs));
	  if (tgv.existing_variations) {
	    const rss = tgv.existing_variations.map(rs => "<a href='" + dbsnp_url + rs + "' target='" + rs + "'>" + rs + "</a>");
	    popup_id2info[popup_id] = "dbSNP: " + rss.join(", ") + "<br>" + popup_id2info[popup_id];
	  }
	  if (tgv.id) {
	    popup_id2tgv[popup_id] = tgv.id;
	    popup_id2info[popup_id] = "TogoVar: <a href='" + togovar_url + tgv.id + "' target='" + tgv.id + "'>" + tgv.id + "</a><br>" + popup_id2info[popup_id];
	  }
	  popup_id2info[popup_id] += "<br>Clinical significance:<br>" + uniq.join("<br>");
	  popup_id2flag[popup_id] = true;
	}
      }
      if (bold_ids.size) schedule_draw();
    } catch (e) {
      console.warn("clin_sig post-processing failed:", e);
    }
  }
}
