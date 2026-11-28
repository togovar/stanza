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
    
    // show popup of a variant / haplotype (el: element with 'popup' class)
    const show_popup = (el) => {
	const popup_id = el.getAttribute("popup_id");
	if (!popup_id) return;
	popup_id_current = popup_id;
	const root_el  = this.root.querySelector("main");
	const view_el  = this.root.querySelector("#haplotype_view");
	const scroll_el  = this.root.querySelector("#haplotype_view_scroll");
	const popup_el = this.root.querySelector("#popup");
	const scale = view_el.scale ? parseFloat(view_el.scale) : 1;
	const headerHeight = view_el.offsetTop - root_el.offsetTop;
	popup_el.innerHTML = popup_id2title[popup_id] + popup_id2info[popup_id];
	popup_el.classList.remove("hidden");
	const scroll_rect = scroll_el.getBoundingClientRect();
	const target_rect = el.getBoundingClientRect();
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

    // click on a variant / haplotype popup element
    const click_popup = (el) => {
      const popup_id = el.getAttribute("popup_id");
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
      this.root.querySelectorAll(".level_mode_li").forEach((el) => {
	el.classList.add("hidden");
      })
      this.root.querySelectorAll("." + mode + "_level_mode_li").forEach((el) => {
	el.classList.remove("hidden");
      })
      return hapid;
    }

    //=============================================================
    //// virtual list view: only rows / columns in (and around) the viewport are rendered
    const VIEW_BUFFER = 20;     // extra rows rendered above / below the viewport
    const COL_BUFFER = 60;      // extra columns (variants) rendered left / right of the viewport
    const SORT_DURATION = 500;  // ms (see .sorting in style.scss)
    let view = {
      level: false,      // level of the current list
      list: [],          // [{id: hapid}, ...] in display order
      sortable: true,    // show sort buttons (false in search mode)
      highlight: new Set(), // highlighted hap ids
      row_height: 0,
      row_width: 0,
      ncol: 0,           // number of columns (variants) of the current level
      col_w: 0,          // average column width (0: render all columns)
      col_left: 0,       // left of the first column in #sort_ul coordinates
      col_x: [],         // left of each column relative to the first column (+ right end at [ncol])
      cols: [0, -1],     // rendered column index range
      rendered: [0, -1], // rendered row index range
      dirty: true,
      animating: false,
      raf: 0
    };
    const seq_cache = new Map(); // hapid -> [column html, ...]
    const bold_ids = new Set();  // popup ids with clinical significance

    const esc_html = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));

    const seq_cols = (hapid) => {
      let cols = seq_cache.get(hapid);
      if (cols) return cols;
      cols = hapid2var[hapid].map(d => {
	if (d.type) return "<span class='c_" + d.type + " v popup v_" + d.popup_id + (bold_ids.has(d.popup_id) ? " v_bold" : "") + "' popup_id='" + d.popup_id + "'>" + esc_html(d.char) + "</span>";
	return esc_html(d.char);
      });
      seq_cache.set(hapid, cols);
      return cols;
    };

    // variant sequence html of the rendered columns (columns outside are replaced by padding)
    const seq_html = (hapid) => {
      const cols = seq_cols(hapid);
      if (!view.col_w) return "'>" + cols.join("");
      const [c0, c1] = view.cols;
      // use measured column positions: a uniform width drifts by sub-pixel rounding over 1000+ columns
      const pad_r = view.col_x[view.ncol] - view.col_x[c1 + 1];
      return "' style='padding-left: " + view.col_x[c0] + "px; padding-right: " + pad_r + "px;'>" + cols.slice(c0, c1 + 1).join("");
    };

    const row_html = (i, shift) => {
      const hapid = view.list[i].id;
      const button = view.sortable ? "<span class='open_button sort_button' title='sort' data-id='" + hapid + "'></span>" : "<span class='no_button'></span>";
      const hl = view.highlight.has(hapid) ? " seq_highlighted" : "";
      const transform = shift ? " transform: translateY(" + shift + "px);" : "";
      return "<li class='hap_li rank_" + view.level + "' data-id='" + hapid + "' style='top: " + (i * view.row_height) + "px; height: " + view.row_height + "px;" + transform + "'>"
	+ button
	+ "<span class='freq popup' style='background-color: " + hapid2color[hapid] + ";' popup_id='" + hapid + "'>  </span>"
	+ "<span class='hapid' data-id='" + hapid + "'>" + hapid + "</span>: "
	+ "<span class='c_seq" + hl + seq_html(hapid) + "</span></li>";
    };

    // row height (needs layout: returns 0 while the stanza is not displayed)
    const measure_row_height = () => {
      const ul = this.root.querySelector("#sort_ul");
      const li = document.createElement("li");
      li.className = "hap_li";
      li.style.visibility = "hidden";
      li.innerHTML = "<span class='open_button sort_button'></span><span class='freq'>  </span><span class='hapid'>a0001</span>: <span class='c_seq'>A<span class='c_g v'>A</span></span>";
      ul.appendChild(li);
      const h = Math.ceil(li.getBoundingClientRect().height / (view_scale() || 1));
      li.remove();
      return h;
    };

    // current css scale of the viewer
    const view_scale = () => {
      // read from the computed transform (offsetWidth is rounded to integer and causes drift on wide views)
      const m = getComputedStyle(this.root.querySelector("#haplotype_view")).transform.match(/^matrix\(([^,]+)/);
      return m ? parseFloat(m[1]) || 1 : 1;
    };

    // column geometry from the frequency row of the current level (same column layout as the rows)
    const measure_cols = () => {
      const spans = this.root.querySelectorAll("#var_freq ." + view.level + "_level_mode_li .v_freq");
      view.ncol = view.list.length ? hapid2var[view.list[0].id].length : spans.length;
      view.col_w = 0;
      if (spans.length < 2 || spans.length != view.ncol) return;
      const s = view_scale();
      const rects = [...spans].map(el => el.getBoundingClientRect());
      const first = rects[0];
      const last = rects[rects.length - 1];
      if (!first.width) return;
      view.col_x = rects.map(r => (r.left - first.left) / s);
      view.col_x.push((last.right - first.left) / s);
      view.col_w = view.col_x[view.ncol] / view.ncol;
      view.col_left = (first.left - this.root.querySelector("#sort_ul").getBoundingClientRect().left) / s;
    };

    const set_list_size = () => {
      this.root.querySelector("#sort_ul").style.height = (view.list.length * view.row_height) + "px";
    };

    // visible column index range [start, end]
    const visible_cols = (scroll_rect, ul_rect, s) => {
      if (!view.col_w) return [0, view.ncol - 1];
      const w = view.col_w * s;
      const x0 = ul_rect.left + view.col_left * s;
      const left = Math.max(scroll_rect.left, 0);
      const right = Math.min(scroll_rect.right, window.innerWidth);
      let start = Math.floor((left - x0) / w);
      let end = Math.ceil((right - x0) / w);
      start = Math.min(Math.max(start, 0), view.ncol - 1);
      end = Math.min(Math.max(end, start), view.ncol - 1);
      return [start, end];
    };

    // visible row / column index ranges {rows: [start, end], cols: [start, end]} (null if not displayed)
    const visible_range = () => {
      const n = view.list.length;
      if (n == 0) return {rows: [0, -1], cols: [0, -1]};
      const scroll_rect = this.root.querySelector("#haplotype_view_scroll").getBoundingClientRect();
      if (!scroll_rect.width) return null;
      const ul_rect = this.root.querySelector("#sort_ul").getBoundingClientRect();
      const s = view_scale();
      const h = view.row_height * s;
      const top = Math.max(scroll_rect.top, 0);
      const bottom = Math.min(scroll_rect.bottom, window.innerHeight);
      let start = 0;
      let end = 50;
      if (bottom > top && h > 0) {
	start = Math.floor((top - ul_rect.top) / h);
	end = Math.ceil((bottom - ul_rect.top) / h);
      }
      start = Math.min(Math.max(start, 0), n - 1);
      end = Math.min(Math.max(end, start), n - 1);
      return {rows: [start, end], cols: visible_cols(scroll_rect, ul_rect, s)};
    };

    // keep the list as wide as its rows (rows are absolutely positioned)
    const update_list_width = () => {
      const ul = this.root.querySelector("#sort_ul");
      const li = ul.querySelector("li");
      if (li && li.offsetWidth > view.row_width) {
	view.row_width = li.offsetWidth;
	ul.style.minWidth = (view.row_width + 20) + "px";
      }
    };

    const render_rows = (force) => {
      view.raf = 0;
      if (view.animating) return;
      const ul = this.root.querySelector("#sort_ul");
      if (!ul || ul.classList.contains("hidden")) return;
      if (!view.row_height) {
	view.row_height = measure_row_height();
	if (!view.row_height) return;
	set_list_size();
	force = true;
      }
      if (!view.col_w && view.ncol > 1) measure_cols();
      const range = visible_range();
      if (!range) return;
      const [vs, ve] = range.rows;
      const [rs, re] = view.rendered;
      const [vc0, vc1] = range.cols;
      const [rc0, rc1] = view.cols;
      if (!force && !view.dirty && vs >= rs && ve <= re && vc0 >= rc0 && vc1 <= rc1) return;
      const start = Math.max(vs - VIEW_BUFFER, 0);
      const end = Math.min(ve + VIEW_BUFFER, view.list.length - 1);
      view.cols = [Math.max(vc0 - COL_BUFFER, 0), Math.min(vc1 + COL_BUFFER, view.ncol - 1)];
      let html = "";
      for (let i = start; i <= end; i++) html += row_html(i);
      ul.innerHTML = html;
      view.rendered = [start, end];
      view.dirty = false;
      update_list_width();
    };

    const schedule_render = () => {
      if (!view.raf) view.raf = requestAnimationFrame(() => render_rows(false));
    };

    // sort same level haplotype (viewer)
    const sort_li = (list, id, remove_button) => {
      const ul = this.root.querySelector("#sort_ul");
      const mode = chk_mode();
      if (view.level != mode) {
	view.level = mode;
	view.row_width = 0;
	ul.style.minWidth = "";
      }
      view.list = list;
      view.sortable = !remove_button;
      view.dirty = true;
      ul.classList.remove("hidden");
      if (!view.row_height) view.row_height = measure_row_height();
      set_list_size();
      measure_cols();
      render_rows(true);
    }

    // sort animation (FLIP: render rows at the new position, then slide them from the old one)
    const sort_animation = (list) => {
      const old_index = new Map(view.list.map((d, i) => [d.id, i]));
      const range = view.animating ? null : visible_range();
      view.list = list;
      view.dirty = true;
      if (!range || !view.row_height) {
	render_rows(true);
	return;
      }
      const [vs, ve] = range.rows;
      const [vc0, vc1] = range.cols;
      view.cols = [Math.max(vc0 - COL_BUFFER, 0), Math.min(vc1 + COL_BUFFER, view.ncol - 1)];
      let rows = new Set();
      for (let i = vs; i <= ve; i++) rows.add(i); // visible at the new position
      list.forEach((d, i) => {                     // visible at the old position
	const o = old_index.get(d.id);
	if (o >= vs && o <= ve) rows.add(i);
      });
      let html = "";
      for (const i of [...rows].sort((a, b) => a - b)) {
	const o = old_index.get(list[i].id) ?? i;
	html += row_html(i, (o - i) * view.row_height);
      }
      const ul = this.root.querySelector("#sort_ul");
      ul.innerHTML = html;
      view.rendered = [0, -1];
      view.animating = true;
      ul.getBoundingClientRect(); // flush styles before starting transition
      ul.querySelectorAll("li").forEach(li => {
	li.classList.add("sorting");
	li.style.transform = "";
      });
      setTimeout(() => {
	view.animating = false;
	render_rows(true);
      }, SORT_DURATION + 50);
    }

    //=============================================================
    //// PNG download: the whole viewer (including rows / columns not rendered in the DOM) is drawn on a canvas from the data
    const PNG = {
      FONT_SIZE: 16, LETTER_SPACING: 6, ROW_H: 23, PAD_L: 20, BTN_W: 16, FREQ_SQ_MR: 8,
      FREQ_Y: 4, FREQ_H: 20, REGION_Y: 34, REGION_H: 18, ROWS_Y: 64, PAD_B: 20
    };
    const PNG_FONT = PNG.FONT_SIZE + "px 'Courier New', monospace";
    const PNG_FONT_BOLD = "bold " + PNG_FONT;
    const PNG_TYPE_COLOR = {a: "#117D00", c: "#3497E3", t: "#F75445", g: "#EB9100"};
    const PNG_REGION_COLOR = {a: "#C9DE8E", c: "#ABECED", t: "#FCCCCC", g: "#FEE487"};
    const PNG_HL_FILL = "rgb(255 255 0 / 0.5)";
    const PNG_HL_STROKE = "#ffb20d";
    const png_sort_button = new Image();
    png_sort_button.src = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAwAAAATCAIAAAArl3v+AAAACXBIWXMAABYlAAAWJQFJUiTwAAAA3UlEQVQokX3SMQ6DMAwFUDcdk5092eEArJCzwMoBkFhYIh+AI7Cwk5ljwMTEnAO4olRpKW3+ksh6ciQ7QM9M0+Scoz/Z0TiOWZbVdf2bEN3zPG/bFgDWdd22LU1TuIQlSRJF0VG21hpjLgaYEKJpGs55wDEAUEohYsCx4wg75m8Bxz66/nW3fVbnLMtSFIUvlWXJ4JJhGHxJSqm1/kbGGGutF4gohDg99yk4513XHXN+d/oSiOg38UJXoZQ6zSksAOAex3Hf9wGxd9JaSykDYg8ROeeqqprn+eePI6IH/fHDFR20o4MAAAAASUVORK5CYII=";

    // rounded rectangle path (ctx.roundRect is not available on older browsers)
    const png_rrect = (ctx, x, y, w, h, r) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    };

    // layout of the current view for the image
    const png_layout = () => {
      const ctx = document.createElement("canvas").getContext("2d");
      ctx.font = PNG_FONT;
      const char_w = ctx.measureText("A").width;
      const cols = var_freq.find(d => d.level == view.level)?.var_data || [];
      const id_len = level_list.find(d => d.level == view.level)?.space.length ?? 5;
      const pitch = char_w + PNG.LETTER_SPACING;
      const freq_sq_x = PNG.PAD_L + PNG.BTN_W;
      const id_x = freq_sq_x + 2 * char_w + PNG.FREQ_SQ_MR;
      const seq_x0 = id_x + (id_len + 2) * char_w; // "<id>: " then sequence
      // highlighted columns from "Highlight positions" (pos or pos-ref-alt)
      const hl_cols = new Set();
      const input = this.root.querySelector("#highlight_positions");
      if (input && !input.disabled) {
	input.value.trim().split(/[\s\,]+/).forEach(pos => {
	  if (pos.match(/^\d+$/)) {
	    cols.forEach((c, i) => { if (c.pos == pos) hl_cols.add(i); });
	  } else if (pos.match(/\d-/)) {
	    const tmp = pos.split(/-/);
	    const id = tmp[1] + tmp[0] + tmp[2] + "_f";
	    cols.forEach((c, i) => { if (c.popup_id == id) hl_cols.add(i); });
	  }
	});
      }
      return {
	char_w, cols, id_len, pitch, freq_sq_x, id_x, seq_x0, hl_cols,
	col_x: (i) => seq_x0 + i * pitch,
	w: seq_x0 + cols.length * pitch + PNG.PAD_L,
	h: PNG.ROWS_Y + view.list.length * PNG.ROW_H + PNG.PAD_B
      };
    };

    const png_draw = (ctx, L) => {
      const {cols, pitch: p, col_x, char_w} = L;
      const LS = PNG.LETTER_SPACING;
      const rows_bottom = PNG.ROWS_Y + view.list.length * PNG.ROW_H;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      // variant frequency row & region level row
      cols.forEach((c, i) => {
	ctx.fillStyle = c.color;
	png_rrect(ctx, col_x(i) - LS / 2, PNG.FREQ_Y, p, PNG.FREQ_H, 5);
	ctx.fill();
	ctx.fillStyle = PNG_REGION_COLOR[c.level.slice(-1)];
	ctx.fillRect(col_x(i) - LS / 2, PNG.REGION_Y, p + 0.5, PNG.REGION_H);
      });
      // highlighted positions
      for (const i of L.hl_cols) {
	const x = col_x(i) - LS / 2;
	const top = PNG.REGION_Y + PNG.REGION_H;
	const h = rows_bottom + 10 - top;
	ctx.fillStyle = PNG_HL_FILL;
	ctx.fillRect(x, top, p, h);
	ctx.strokeStyle = PNG_HL_STROKE;
	ctx.lineWidth = 1;
	ctx.strokeRect(x + 0.5, top + 0.5, p - 1, h - 1);
      }
      // haplotype rows
      const seq_w = cols.length * p;
      view.list.forEach((d, r) => {
	const hapid = d.id;
	const vars = hapid2var[hapid];
	const y = PNG.ROWS_Y + r * PNG.ROW_H;
	const yc = y + PNG.ROW_H / 2 + 1;
	if (view.sortable && png_sort_button.complete) {
	  ctx.save();
	  ctx.translate(PNG.PAD_L + PNG.BTN_W / 2, y + PNG.ROW_H / 2);
	  ctx.rotate(-Math.PI / 2);
	  ctx.drawImage(png_sort_button, -PNG.BTN_W / 2 + 2, -PNG.BTN_W / 2 + 2, 8, 8 * 19 / 12);
	  ctx.restore();
	}
	ctx.fillStyle = hapid2color[hapid];
	png_rrect(ctx, L.freq_sq_x, y + 2.5, 2 * char_w, PNG.ROW_H - 5, 5);
	ctx.fill();
	ctx.font = PNG_FONT_BOLD;
	ctx.fillStyle = "#0d6efd";
	ctx.fillText(hapid, L.id_x, yc);
	ctx.font = PNG_FONT;
	ctx.fillStyle = "#000000";
	ctx.fillText(":", L.id_x + L.id_len * char_w, yc);
	if (view.highlight.has(hapid)) {
	  ctx.fillStyle = PNG_HL_FILL;
	  png_rrect(ctx, L.seq_x0 - 10, y + 1.5, seq_w - LS + 15, PNG.ROW_H - 3, 5);
	  ctx.fill();
	  ctx.strokeStyle = PNG_HL_STROKE;
	  ctx.lineWidth = 1;
	  ctx.stroke();
	}
	for (let i = 0; i < vars.length; i++) {
	  if (!vars[i].type) continue;
	  ctx.fillStyle = PNG_TYPE_COLOR[vars[i].type];
	  ctx.fillRect(col_x(i) - LS / 2, y + 1.5, p, PNG.ROW_H - 3);
	}
	let font = PNG_FONT;
	for (let i = 0; i < vars.length; i++) {
	  const v = vars[i];
	  if (!v.char) continue;
	  const f = v.type && bold_ids.has(v.popup_id) ? PNG_FONT_BOLD : PNG_FONT;
	  if (f != font) {
	    font = f;
	    ctx.font = font;
	  }
	  ctx.fillStyle = v.type ? "#ffffff" : "#000000";
	  ctx.fillText(v.char, col_x(i), yc);
	}
      });
    };

    const download_image = async () => {
      const msg = this.root.querySelector("#download_msg");
      const button = this.root.querySelector("#download_png");
      if (!view.level || button.disabled) return;
      button.disabled = true;
      msg.textContent = "generating...";
      await new Promise(res => setTimeout(res, 20)); // let the message be painted
      const L = png_layout();
      const {w, h} = L;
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
	png_draw(ctx, L);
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
      // Viewer events (delegated: rows are re-rendered by the virtual list)
      const view_el = this.root.querySelector("#haplotype_view");
      view_el.addEventListener("mouseover", (e) => {
	const el = e.target.closest(".popup");
	if (el && view_el.contains(el)) show_popup(el);
      });
      view_el.addEventListener("click", (e) => {
	const sort_button = e.target.closest(".sort_button");
	if (sort_button) {
	  const mode = this.root.querySelector("input:checked[name=mode]").value;
	  const id = sort_button.dataset.id;
	  sort_animation(sort_hapid(mode, id));
	  return;
	}
	const hapid_el = e.target.closest(".hapid");
	if (hapid_el?.dataset.id) {
	  window.open("https://jogo.csml.org/haplotype_detail?regionname=" + region + "&hapid=" + hapid_el.dataset.id);
	  return;
	}
	const popup_el = e.target.closest(".popup");
	if (popup_el && view_el.contains(popup_el)) click_popup(popup_el);
      });
      // Re-render visible rows on scroll / resize
      const scroll_el = this.root.querySelector("#haplotype_view_scroll");
      scroll_el.addEventListener("scroll", schedule_render, {passive: true});
      if (this._jogoHapWindowListener) {
	window.removeEventListener("scroll", this._jogoHapWindowListener, true);
	window.removeEventListener("resize", this._jogoHapWindowListener);
      }
      this._jogoHapWindowListener = schedule_render;
      window.addEventListener("scroll", schedule_render, {passive: true, capture: true});
      window.addEventListener("resize", schedule_render);
      this._jogoHapResizeObserver?.disconnect();
      this._jogoHapResizeObserver = new ResizeObserver(schedule_render); // e.g. parent display: none -> block
      this._jogoHapResizeObserver.observe(scroll_el);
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
	const new_scroll_width = haplotype_div.scrollWidth;
	if (new_scroll_width > scroll_width) scroll_width = new_scroll_width;
	min_scale = view_width / scroll_width;
	if (min_scale > 0.5) min_scale = 0.5;
	if (haplotype_div.scale < 1) {
	  if (haplotype_div.scale < min_scale) haplotype_div.scale = min_scale;
	  button_left = mv_width * (scale - min_scale) / (1 - min_scale);
	  scale_button.style.left = button_left + "px";
	  haplotype_div.style.transform = "scale(" + scale + ")";
	  schedule_render();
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
	  haplotype_div.style.transform = "scale(" + scale + ")";
	  haplotype_div.scale = scale;
	  schedule_render();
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
	  scroll_width = haplotype_div.scrollWidth;
	  min_scale = view_width / scroll_width;
	  if (min_scale > 0.5) min_scale = 0.5;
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
      view.dirty = true;
      schedule_render();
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
      this.root.querySelectorAll(".v_highlight").forEach(el => {
	el.classList.remove("v_highlighted");
      });
      const height = this.root.querySelector("#sort_ul").offsetHeight;
      this.root.querySelector("#highlight_positions").value.trim().split(/[\s\,]+/).forEach(pos => {
	if (pos.match(/^\d+$/)) {
	  this.root.querySelectorAll(".highlight" + pos).forEach(el => {
	    el.classList.add("v_highlighted");
	    el.style.height = (height + 20) + "px";
	  });
	} else if (pos.match(/\d-/)) {
	  const tmp = pos.split(/-/);
	  const el = this.root.querySelector("#highlight" + tmp[1] + tmp[0] + tmp[2] + "_f");
	  if (el) {
	    el.classList.add("v_highlighted");
	    el.style.height = (height + 20) + "px";
	  }
	}
      });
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
    let region_level = [];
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
    
    // construct region-level data
    for (const [i, level] of var_freq.entries()) {
      let seq = "";
      let pre_level = undefined;
      region_level[i] = {level: var_freq[i].level, space: var_freq[i].space, region_data: []};
      for (const v of level.var_data) {
	if (pre_level && pre_level != v.level) {
	  region_level[i].region_data.push({
	    seq: seq,
	    level: pre_level
	  });
	  seq = "";
	}
	seq += " ";
	pre_level = v.level;
      }
      region_level[i].region_data.push({
	seq: seq,
	level: pre_level
      });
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
    
    // render explorer
    this.renderTemplate(
      {
        template: 'stanza.html.hbs',
        parameters: {
	  title: stanza_title,
	  // haplotype rows are rendered by render_rows() (virtual list)
	  var_freq: var_freq,
	  region: region_level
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
      if (bold_ids.size) {
	seq_cache.clear();
	view.dirty = true;
	schedule_render();
      }
    } catch (e) {
      console.warn("clin_sig post-processing failed:", e);
    }
  }
}
