# Jogo haplotype explorer (canvas)

Canvas rendering version of `jogo-haplotype-explorer`.
The haplotype rows, the variant frequency row, the region row and the highlights are drawn on a
viewport-sized canvas instead of DOM elements, so large genes can be displayed and scrolled lightly.
Controls and behaviors are the same as `jogo-haplotype-explorer`.
"Download image" saves the whole viewer (including the area outside the viewport) as a PNG image.
