(function () {
  var scriptEl =
    document.currentScript ||
    document.querySelector('script[src*="embed.js"]');

  var scriptSrc = scriptEl ? scriptEl.getAttribute("src") || "" : "";
  var origin = window.location.origin;
  try {
    if (scriptSrc) {
      origin = new URL(scriptSrc, window.location.href).origin;
    }
  } catch {
    origin = window.location.origin;
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function resolveAssetUrl(url) {
    if (!url) return "";
    if (
      url.indexOf("http://") === 0 ||
      url.indexOf("https://") === 0 ||
      url.indexOf("data:") === 0
    ) {
      return url;
    }
    if (url.charAt(0) === "/") {
      return origin + url;
    }
    return origin + "/" + url;
  }

  function starsText(rating) {
    var r = Math.max(1, Math.min(5, Math.round(Number(rating) || 5)));
    var out = "";
    for (var i = 0; i < 5; i++) {
      out += i < r ? "★" : "☆";
    }
    return out;
  }

  function fitClass(fit) {
    if (fit === "Runs Small") return "fp-fit-small";
    if (fit === "Runs Large") return "fp-fit-large";
    return "fp-fit-tts";
  }

  function recomputeStats(reviews, availableSizes) {
    var total = reviews.length;
    var ratingSum = 0;
    var small = 0;
    var tts = 0;
    var large = 0;
    var bodyTagged = 0;

    for (var i = 0; i < total; i++) {
      var r = reviews[i];
      ratingSum += Number(r.rating) || 5;
      if (r.fitFeedback === "Runs Small") small++;
      else if (r.fitFeedback === "Runs Large") large++;
      else tts++;
      if (r.heightCm != null && r.weightKg != null) bodyTagged++;
    }

    var pct = function (c) {
      return total > 0 ? Math.round((c / total) * 100) : 0;
    };

    return {
      totalReviews: total,
      bodyTaggedReviews: bodyTagged,
      averageRating: total > 0 ? Number((ratingSum / total).toFixed(1)) : 0,
      fitBreakdown: {
        runsSmall: { count: small, percentage: pct(small) },
        trueToSize: { count: tts, percentage: pct(tts) },
        runsLarge: { count: large, percentage: pct(large) },
      },
      availableSizes: availableSizes,
    };
  }

  var FULL_LADDER = ["XS", "S", "M", "L", "XL", "XXL"];

  function shiftEmbedSize(baseSize, delta, pool) {
    var sizes = pool && pool.length ? pool : FULL_LADDER;
    var idx = sizes.indexOf(baseSize);
    if (idx !== -1) {
      return sizes[Math.max(0, Math.min(sizes.length - 1, idx + delta))];
    }
    var lIdx = FULL_LADDER.indexOf(String(baseSize || "M").toUpperCase());
    if (lIdx !== -1) {
      var target = FULL_LADDER[Math.max(0, Math.min(FULL_LADDER.length - 1, lIdx + delta))];
      if (sizes.indexOf(target) !== -1) return target;
    }
    return sizes[Math.floor(sizes.length / 2)] || baseSize || "M";
  }

  function computeBodyMatch(reviews, hVal, wVal, availableSizes, stats) {
    var hasH = hVal !== "" && !isNaN(Number(hVal));
    var hasW = wVal !== "" && !isNaN(Number(wVal));
    var targetH = hasH ? Number(hVal) : 175;
    var targetW = hasW ? Number(wVal) : 72;
    var matchedIds = {};
    var matches = [];
    var bodyTagged = [];

    for (var i = 0; i < reviews.length; i++) {
      var r = reviews[i];
      if (r.heightCm != null && r.weightKg != null) {
        var hDiff = r.heightCm - targetH;
        var wDiff = r.weightKg - targetW;
        var dist = Math.sqrt((hDiff / 5) * (hDiff / 5) + (wDiff / 6) * (wDiff / 6));
        bodyTagged.push({ review: r, dist: dist });
      }
      if (hasH || hasW) {
        var hOk = !hasH || (r.heightCm != null && Math.abs(r.heightCm - targetH) <= 5);
        var wOk = !hasW || (r.weightKg != null && Math.abs(r.weightKg - targetW) <= 6);
        var hasOne = (hasH && r.heightCm != null) || (hasW && r.weightKg != null);
        if (hasOne && hOk && wOk) {
          matchedIds[r.id] = true;
          matches.push(r);
        }
      }
    }

    bodyTagged.sort(function (a, b) {
      return a.dist - b.dist;
    });

    if (!hasH && !hasW) {
      return { active: false, matchedIds: {}, matches: [], recText: null, tierLabel: null };
    }

    // Tier 1: Exact Body Match
    if (matches.length > 0) {
      var sizeCounts = {};
      var topSize = matches[0].sizeBought;
      var topCount = 0;
      for (var j = 0; j < matches.length; j++) {
        var s = matches[j].sizeBought;
        sizeCounts[s] = (sizeCounts[s] || 0) + 1;
        if (sizeCounts[s] > topCount) {
          topCount = sizeCounts[s];
          topSize = s;
        }
      }
      var smallC = 0;
      var largeC = 0;
      var ttsC = 0;
      for (var k = 0; k < matches.length; k++) {
        if (matches[k].sizeBought === topSize) {
          if (matches[k].fitFeedback === "Runs Small") smallC++;
          else if (matches[k].fitFeedback === "Runs Large") largeC++;
          else ttsC++;
        }
      }
      var delta = smallC > ttsC && smallC >= largeC ? 1 : largeC > ttsC && largeC > smallC ? -1 : 0;
      var recSize = shiftEmbedSize(topSize, delta, availableSizes);
      var pct = Math.round((topCount / matches.length) * 100);
      return {
        active: true,
        matchedIds: matchedIds,
        matches: matches,
        tierLabel: "Exact Body Match",
        recText:
          "Recommended Size: " +
          recSize +
          " (" +
          pct +
          "% of " +
          matches.length +
          " matching shoppers bought " +
          topSize +
          ")",
      };
    }

    // Tier 2: Nearest Neighbor Match
    if (bodyTagged.length > 0) {
      var nearest = bodyTagged[0].review;
      var hD = targetH - nearest.heightCm;
      var wD = targetW - nearest.weightKg;
      var shift = 0;
      if (wD >= 8 || (wD >= 5 && hD >= 6) || hD >= 10) shift += 1;
      else if (wD <= -8 || (wD <= -5 && hD <= -6) || hD <= -10) shift -= 1;
      if (nearest.fitFeedback === "Runs Small") shift += 1;
      else if (nearest.fitFeedback === "Runs Large") shift -= 1;
      shift = Math.max(-1, Math.min(1, shift));
      var nearRec = shiftEmbedSize(nearest.sizeBought, shift, availableSizes);
      return {
        active: true,
        matchedIds: matchedIds,
        matches: [],
        tierLabel: "Closest Build Match",
        recText:
          "Recommended Size: " +
          nearRec +
          " (Based on closest fit: " +
          nearest.authorName +
          ", " +
          nearest.heightCm +
          "cm / " +
          nearest.weightKg +
          "kg wore " +
          nearest.sizeBought +
          ", plus overall fit feedback)",
      };
    }

    // Tier 3: Smart Fit Estimate (Body Chart + Consensus)
    var frameIdx = (targetH - 155) / 8 + (targetW - 52) / 10;
    var baseChart =
      frameIdx < 1.0
        ? "XS"
        : frameIdx < 2.2
          ? "S"
          : frameIdx < 3.4
            ? "M"
            : frameIdx < 4.7
              ? "L"
              : frameIdx < 6.0
                ? "XL"
                : "XXL";
    var fb = stats && stats.fitBreakdown;
    var cDelta = 0;
    if (fb && fb.runsSmall.count > fb.trueToSize.count && fb.runsSmall.count > fb.runsLarge.count) {
      cDelta = 1;
    } else if (fb && fb.runsLarge.count > fb.trueToSize.count && fb.runsLarge.count > fb.runsSmall.count) {
      cDelta = -1;
    }
    var estSize = shiftEmbedSize(baseChart, cDelta, availableSizes);
    return {
      active: true,
      matchedIds: matchedIds,
      matches: [],
      tierLabel: "Smart Fit Estimate",
      recText:
        "Recommended Size: " +
        estSize +
        " (Estimated from your build + overall product fit consensus)",
    };
  }

  var STYLES = [
    ":host { all: initial; display: block; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #141413; }",
    "* { box-sizing: border-box; }",
    ".fp-wrap { background: #ffffff; border: 1px solid #e7e5e4; border-radius: 16px; padding: 20px; box-shadow: 0 1px 4px rgba(0,0,0,0.04); }",
    ".fp-header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 12px; border-bottom: 1px solid #f5f5f4; padding-bottom: 14px; }",
    ".fp-brand { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #047857; background: #ecfdf5; border: 1px solid #a7f3d0; padding: 3px 10px; border-radius: 999px; }",
    ".fp-title { margin: 6px 0 2px; font-size: 17px; font-weight: 700; color: #1c1917; }",
    ".fp-sub { margin: 0; font-size: 12px; color: #78716c; }",
    ".fp-header-right { display: flex; align-items: center; gap: 12px; }",
    ".fp-rating-box { text-align: right; }",
    ".fp-rating-num { font-size: 18px; font-weight: 700; color: #1c1917; }",
    ".fp-stars { color: #f59e0b; font-size: 13px; letter-spacing: 1px; }",
    ".fp-cta-add { background: #1c1917; color: #fff; border: none; border-radius: 10px; padding: 8px 12px; font-size: 12px; font-weight: 600; cursor: pointer; }",
    ".fp-cta-add:hover { background: #292524; }",
    ".fp-fit-summary { margin-top: 14px; background: #fafaf9; border: 1px solid #f5f5f4; border-radius: 12px; padding: 12px; }",
    ".fp-fit-headline { display: flex; justify-content: space-between; align-items: center; font-size: 12px; font-weight: 700; color: #1c1917; margin-bottom: 8px; }",
    ".fp-fit-pill-tts { color: #047857; }",
    ".fp-breakdown { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }",
    ".fp-bar-label { display: flex; justify-content: space-between; font-size: 11px; color: #44403c; margin-bottom: 4px; font-weight: 600; }",
    ".fp-bar-track { height: 6px; background: #e7e5e4; border-radius: 999px; overflow: hidden; }",
    ".fp-bar-fill { height: 100%; border-radius: 999px; background: #1c1917; }",
    ".fp-bar-fill.tts { background: #059669; }",
    ".fp-gallery { display: flex; gap: 8px; overflow-x: auto; margin-top: 14px; padding-bottom: 4px; }",
    ".fp-thumb { width: 66px; height: 66px; flex: 0 0 auto; border-radius: 10px; overflow: hidden; border: 1px solid #e7e5e4; cursor: pointer; position: relative; padding: 0; background: #f5f5f4; }",
    ".fp-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }",
    ".fp-thumb span { position: absolute; right: 4px; bottom: 4px; background: rgba(28,25,23,0.85); color: #fff; font-size: 9px; font-weight: 700; padding: 1px 4px; border-radius: 4px; }",
    ".fp-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 14px; padding: 12px; background: #f5f5f4; border-radius: 12px; }",
    ".fp-field { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: #44403c; }",
    ".fp-input { width: 72px; padding: 6px 8px; border: 1px solid #d6d3d1; border-radius: 8px; font-size: 12px; background: #fff; color: #1c1917; }",
    ".fp-btn { border: 1px solid #d6d3d1; background: #fff; color: #1c1917; border-radius: 8px; padding: 6px 10px; font-size: 12px; font-weight: 600; cursor: pointer; }",
    ".fp-btn.active { background: #047857; border-color: #047857; color: #fff; }",
    ".fp-rec { margin-top: 12px; padding: 10px 12px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 10px; font-size: 12px; color: #064e3b; font-weight: 600; }",
    ".fp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(215px, 1fr)); gap: 12px; margin-top: 14px; }",
    ".fp-card { border: 1px solid #e7e5e4; border-radius: 12px; overflow: hidden; background: #fff; display: flex; flex-direction: column; }",
    ".fp-card.matched { border-color: #10b981; box-shadow: 0 0 0 1px #6ee7b7; }",
    ".fp-card-img { width: 100%; height: 175px; object-fit: cover; display: block; background: #f5f5f4; cursor: pointer; }",
    ".fp-card-body { padding: 12px; flex: 1; display: flex; flex-direction: column; gap: 6px; }",
    ".fp-card-top { display: flex; justify-content: space-between; align-items: center; gap: 6px; }",
    ".fp-author { font-size: 12px; font-weight: 700; color: #1c1917; }",
    ".fp-badges { display: flex; flex-wrap: wrap; gap: 4px; }",
    ".fp-badge { font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 6px; }",
    ".fp-size { background: #1c1917; color: #fff; }",
    ".fp-fit-tts { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }",
    ".fp-fit-small { background: #fffbeb; color: #92400e; border: 1px solid #fde68a; }",
    ".fp-fit-large { background: #f0f9ff; color: #075985; border: 1px solid #bae6fd; }",
    ".fp-match-pill { background: #059669; color: #fff; }",
    ".fp-stats { font-size: 11px; color: #78716c; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }",
    ".fp-comment { margin: 0; font-size: 12px; line-height: 1.45; color: #44403c; }",
    ".fp-empty { padding: 24px; text-align: center; font-size: 13px; color: #78716c; border: 1px dashed #d6d3d1; border-radius: 12px; margin-top: 12px; }",
    ".fp-modal { position: fixed; inset: 0; background: rgba(12,10,9,0.7); display: flex; align-items: center; justify-content: center; z-index: 999999; padding: 16px; }",
    ".fp-modal-inner { max-width: 480px; width: 100%; background: #fff; border-radius: 16px; overflow: hidden; box-shadow: 0 20px 50px rgba(0,0,0,0.25); }",
    ".fp-modal-photo { width: 100%; max-height: 70vh; object-fit: contain; background: #1c1917; display: block; }",
    ".fp-modal-bar { padding: 12px 16px; display: flex; justify-content: space-between; align-items: center; font-size: 12px; border-bottom: 1px solid #f5f5f4; }",
    ".fp-form { padding: 16px; display: flex; flex-direction: column; gap: 12px; }",
    ".fp-form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }",
    ".fp-form-label { display: block; font-size: 11px; font-weight: 600; color: #44403c; margin-bottom: 4px; }",
    ".fp-form-ctrl { width: 100%; padding: 8px 10px; border: 1px solid #d6d3d1; border-radius: 8px; font-size: 12px; font-family: inherit; }",
    ".fp-form-err { background: #fef2f2; color: #b91c1c; padding: 8px 10px; border-radius: 8px; font-size: 11px; font-weight: 600; }",
    ".fp-form-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; }",
    "@media (max-width: 600px) { .fp-breakdown { grid-template-columns: 1fr; } .fp-form-row { grid-template-columns: 1fr; } }",
  ].join("\n");

  function mountWidget(containerEl) {
    if (!containerEl) return;
    if (containerEl.__fpMountedProductId === containerEl.getAttribute("data-product-id")) {
      return;
    }

    var productId = containerEl.getAttribute("data-product-id") || "";
    var sku = containerEl.getAttribute("data-sku") || "";
    containerEl.__fpMountedProductId = productId;

    var shadow = containerEl.shadowRoot || containerEl.attachShadow({ mode: "open" });

    var state = {
      loading: true,
      error: null,
      data: null,
      heightCm: "176",
      weightKg: "73",
      onlyMatches: false,
      lightboxPhoto: null,
      showAddModal: false,
      submitting: false,
      submitError: null,
      toast: null,
    };

    function render() {
      if (state.loading) {
        shadow.innerHTML =
          "<style>" +
          STYLES +
          "</style><div class='fp-wrap'><p class='fp-sub'>Loading FitProof sizing & customer reviews...</p></div>";
        return;
      }
      if (state.error || !state.data) {
        shadow.innerHTML =
          "<style>" +
          STYLES +
          "</style><div class='fp-wrap'><p class='fp-sub'>FitProof could not load reviews: " +
          escapeHtml(state.error || "Unknown error") +
          "</p></div>";
        return;
      }

      var product = state.data.product;
      var reviews = state.data.reviews || [];
      var stats = recomputeStats(reviews, product.availableSizes || ["XS", "S", "M", "L", "XL"]);
      var bodyMatch = computeBodyMatch(
        reviews,
        state.heightCm,
        state.weightKg,
        product.availableSizes || ["XS", "S", "M", "L", "XL"],
        stats
      );

      var displayed =
        state.onlyMatches && bodyMatch.active && bodyMatch.matches.length > 0
          ? bodyMatch.matches
          : reviews;
      var photoReviews = reviews.filter(function (r) {
        return Boolean(r.photoUrl);
      });

      var html = "<style>" + STYLES + "</style><div class='fp-wrap'>";

      // Header
      html += "<div class='fp-header'>";
      html += "<div>";
      html += "<span class='fp-brand'>FitProof Verified Sizing</span>";
      html += "<h3 class='fp-title'>" + escapeHtml(product.title) + "</h3>";
      html +=
        "<p class='fp-sub'>SKU: " +
        escapeHtml(product.sku) +
        " · " +
        stats.totalReviews +
        " verified reviews</p>";
      html += "</div>";
      html += "<div class='fp-header-right'>";
      html += "<div class='fp-rating-box'>";
      html +=
        "<div class='fp-rating-num'>" +
        (stats.totalReviews ? stats.averageRating + " / 5" : "New") +
        "</div>";
      html += "<div class='fp-stars'>" + starsText(stats.averageRating || 5) + "</div>";
      html += "</div>";
      html +=
        "<button type='button' id='fp-open-add' class='fp-cta-add'>+ Add Your Fit</button>";
      html += "</div></div>";

      if (state.toast) {
        html += "<div class='fp-rec'>" + escapeHtml(state.toast) + "</div>";
      }

      // Overall Fit Bar
      if (stats.totalReviews > 0) {
        html += "<div class='fp-fit-summary'>";
        html +=
          "<div class='fp-fit-headline'><span>Overall Fit Consensus</span><span class='fp-fit-pill-tts'>" +
          stats.fitBreakdown.trueToSize.percentage +
          "% True to Size</span></div>";
        html += "<div class='fp-breakdown'>";
        var bars = [
          {
            label: "Runs Small",
            pct: stats.fitBreakdown.runsSmall.percentage,
            cls: "",
          },
          {
            label: "True to Size",
            pct: stats.fitBreakdown.trueToSize.percentage,
            cls: "tts",
          },
          {
            label: "Runs Large",
            pct: stats.fitBreakdown.runsLarge.percentage,
            cls: "",
          },
        ];
        for (var b = 0; b < bars.length; b++) {
          html +=
            "<div><div class='fp-bar-label'><span>" +
            bars[b].label +
            "</span><span>" +
            bars[b].pct +
            "%</span></div><div class='fp-bar-track'><div class='fp-bar-fill " +
            bars[b].cls +
            "' style='width:" +
            bars[b].pct +
            "%'></div></div></div>";
        }
        html += "</div></div>";
      }

      // Photo gallery strip
      if (photoReviews.length > 0) {
        html += "<div class='fp-gallery'>";
        for (var p = 0; p < photoReviews.length; p++) {
          var pr = photoReviews[p];
          var resolved = resolveAssetUrl(pr.photoUrl);
          html +=
            "<button type='button' class='fp-thumb' data-photo='" +
            escapeHtml(resolved) +
            "' data-caption='" +
            escapeHtml(pr.authorName + " · Size " + pr.sizeBought) +
            "'><img src='" +
            escapeHtml(resolved) +
            "' alt='Fit photo' /><span>" +
            escapeHtml(pr.sizeBought) +
            "</span></button>";
        }
        html += "</div>";
      }

      if (bodyMatch.recText) {
        html +=
          "<div class='fp-rec' id='fp-rec-banner'>" +
          (bodyMatch.tierLabel
            ? "<strong>[" + escapeHtml(bodyMatch.tierLabel) + "]</strong> "
            : "") +
          escapeHtml(bodyMatch.recText) +
          "</div>";
      }

      // Body-match sliders & controls
      html += "<div class='fp-controls'>";
      html +=
        "<label class='fp-field'>Height (cm)<input class='fp-input' id='fp-h' type='number' min='145' max='205' value='" +
        escapeHtml(state.heightCm) +
        "' /><input id='fp-h-range' type='range' min='150' max='200' value='" +
        escapeHtml(state.heightCm || "176") +
        "' /></label>";
      html +=
        "<label class='fp-field'>Weight (kg)<input class='fp-input' id='fp-w' type='number' min='42' max='125' value='" +
        escapeHtml(state.weightKg) +
        "' /><input id='fp-w-range' type='range' min='45' max='115' value='" +
        escapeHtml(state.weightKg || "73") +
        "' /></label>";
      html +=
        "<button type='button' id='fp-toggle-match' class='fp-btn " +
        (state.onlyMatches ? "active" : "") +
        "'>" +
        (state.onlyMatches
          ? "Showing Best Matches (" + displayed.length + ")"
          : "Filter to My Build (±5cm / ±6kg)") +
        "</button>";
      html += "<button type='button' id='fp-reset' class='fp-btn'>Reset</button>";
      html += "</div>";

      // Reviews Grid
      if (displayed.length === 0) {
        html +=
          "<div class='fp-empty'>No reviews yet. Click '+ Add Your Fit' to share the first one!</div>";
      } else {
        html += "<div class='fp-grid'>";
        for (var i = 0; i < displayed.length; i++) {
          var rev = displayed[i];
          var isMatch = Boolean(bodyMatch.matchedIds[rev.id]);
          html += "<article class='fp-card " + (isMatch ? "matched" : "") + "'>";
          if (rev.photoUrl) {
            var imgUrl = resolveAssetUrl(rev.photoUrl);
            html +=
              "<img class='fp-card-img' src='" +
              escapeHtml(imgUrl) +
              "' alt='" +
              escapeHtml(rev.authorName) +
              "' data-photo='" +
              escapeHtml(imgUrl) +
              "' data-caption='" +
              escapeHtml(rev.authorName + " · Size " + rev.sizeBought) +
              "' />";
          }
          html += "<div class='fp-card-body'>";
          html +=
            "<div class='fp-card-top'><span class='fp-author'>" +
            escapeHtml(rev.authorName) +
            "</span><span class='fp-stars'>" +
            starsText(rev.rating) +
            "</span></div>";
          html += "<div class='fp-badges'>";
          html +=
            "<span class='fp-badge fp-size'>Size " +
            escapeHtml(rev.sizeBought) +
            "</span>";
          html +=
            "<span class='fp-badge " +
            fitClass(rev.fitFeedback) +
            "'>" +
            escapeHtml(rev.fitFeedback) +
            "</span>";
          if (isMatch) {
            html += "<span class='fp-badge fp-match-pill'>Body Match</span>";
          }
          html += "</div>";
          html +=
            "<div class='fp-stats'>" +
            (rev.heightCm && rev.weightKg
              ? rev.heightCm + "cm · " + rev.weightKg + "kg"
              : "Body stats not provided") +
            "</div>";
          html += "<p class='fp-comment'>“" + escapeHtml(rev.comment) + "”</p>";
          html += "</div></article>";
        }
        html += "</div>";
      }

      // Photo Lightbox Modal
      if (state.lightboxPhoto) {
        html +=
          "<div class='fp-modal' id='fp-modal'><div class='fp-modal-inner'><img class='fp-modal-photo' src='" +
          escapeHtml(state.lightboxPhoto.url) +
          "' alt='Preview' /><div class='fp-modal-bar'><strong>" +
          escapeHtml(state.lightboxPhoto.caption) +
          "</strong><button type='button' id='fp-close-modal' class='fp-btn'>Close</button></div></div></div>";
      }

      // "+ Add Your Fit" Quick-Submit Modal inside Shadow DOM
      if (state.showAddModal) {
        var sizes = product.availableSizes || ["XS", "S", "M", "L", "XL"];
        html += "<div class='fp-modal' id='fp-add-modal'><div class='fp-modal-inner'>";
        html +=
          "<div class='fp-modal-bar'><strong>+ Add Your Fit — " +
          escapeHtml(product.title) +
          "</strong><button type='button' id='fp-close-add' class='fp-btn'>✕</button></div>";
        html += "<form class='fp-form' id='fp-add-form'>";
        html += "<div class='fp-form-row'>";
        html +=
          "<div><label class='fp-form-label'>Your Name *</label><input class='fp-form-ctrl' name='authorName' required placeholder='e.g. Alex R.' /></div>";
        html +=
          "<div><label class='fp-form-label'>Rating</label><select class='fp-form-ctrl' name='rating'><option value='5'>5 ★</option><option value='4'>4 ★</option><option value='3'>3 ★</option><option value='2'>2 ★</option><option value='1'>1 ★</option></select></div>";
        html += "</div>";
        html += "<div class='fp-form-row'>";
        html += "<div><label class='fp-form-label'>Size Bought *</label><select class='fp-form-ctrl' name='sizeBought'>";
        for (var sIdx = 0; sIdx < sizes.length; sIdx++) {
          html +=
            "<option value='" +
            escapeHtml(sizes[sIdx]) +
            "'>" +
            escapeHtml(sizes[sIdx]) +
            "</option>";
        }
        html += "</select></div>";
        html +=
          "<div><label class='fp-form-label'>Fit Feedback</label><select class='fp-form-ctrl' name='fitFeedback'><option value='True to Size'>True to Size</option><option value='Runs Small'>Runs Small</option><option value='Runs Large'>Runs Large</option></select></div>";
        html += "</div>";
        html += "<div class='fp-form-row'>";
        html +=
          "<div><label class='fp-form-label'>Height (cm, optional)</label><input class='fp-form-ctrl' type='number' min='120' max='230' name='heightCm' value='" +
          escapeHtml(state.heightCm) +
          "' placeholder='e.g. 176' /></div>";
        html +=
          "<div><label class='fp-form-label'>Weight (kg, optional)</label><input class='fp-form-ctrl' type='number' min='35' max='220' name='weightKg' value='" +
          escapeHtml(state.weightKg) +
          "' placeholder='e.g. 73' /></div>";
        html += "</div>";
        html +=
          "<div><label class='fp-form-label'>Fit Notes *</label><textarea class='fp-form-ctrl' name='comment' rows='2' required placeholder='How does it fit across shoulders, chest, or length?'></textarea></div>";
        html +=
          "<div><label class='fp-form-label'>Photo URL (optional)</label><input class='fp-form-ctrl' name='photoUrl' placeholder='https://...' /></div>";

        if (state.submitError) {
          html += "<div class='fp-form-err'>" + escapeHtml(state.submitError) + "</div>";
        }

        html += "<div class='fp-form-actions'>";
        html += "<button type='button' id='fp-cancel-add' class='fp-btn'>Cancel</button>";
        html +=
          "<button type='submit' class='fp-cta-add' " +
          (state.submitting ? "disabled" : "") +
          ">" +
          (state.submitting ? "Saving..." : "Submit Fit Review") +
          "</button>";
        html += "</div></form></div></div>";
      }

      html += "</div>";
      shadow.innerHTML = html;

      // Bind DOM listeners inside Shadow Root
      var hEl = shadow.getElementById("fp-h");
      var wEl = shadow.getElementById("fp-w");
      var hRange = shadow.getElementById("fp-h-range");
      var wRange = shadow.getElementById("fp-w-range");
      var recBanner = shadow.getElementById("fp-rec-banner");
      var toggleEl = shadow.getElementById("fp-toggle-match");
      var resetEl = shadow.getElementById("fp-reset");
      var openAddEl = shadow.getElementById("fp-open-add");

      function updateBannerLive() {
        var nextMatch = computeBodyMatch(
          reviews,
          state.heightCm,
          state.weightKg,
          product.availableSizes || ["XS", "S", "M", "L", "XL"],
          stats
        );
        if (recBanner && nextMatch.recText) {
          recBanner.innerHTML =
            (nextMatch.tierLabel
              ? "<strong>[" + escapeHtml(nextMatch.tierLabel) + "]</strong> "
              : "") + escapeHtml(nextMatch.recText);
        }
      }

      if (hRange) {
        hRange.addEventListener("input", function (ev) {
          state.heightCm = ev.target.value;
          if (hEl) hEl.value = ev.target.value;
          updateBannerLive();
        });
        hRange.addEventListener("change", function (ev) {
          state.heightCm = ev.target.value;
          render();
        });
      }
      if (wRange) {
        wRange.addEventListener("input", function (ev) {
          state.weightKg = ev.target.value;
          if (wEl) wEl.value = ev.target.value;
          updateBannerLive();
        });
        wRange.addEventListener("change", function (ev) {
          state.weightKg = ev.target.value;
          render();
        });
      }
      if (hEl) {
        hEl.addEventListener("change", function (ev) {
          state.heightCm = ev.target.value;
          render();
        });
      }
      if (wEl) {
        wEl.addEventListener("change", function (ev) {
          state.weightKg = ev.target.value;
          render();
        });
      }
      if (toggleEl) {
        toggleEl.addEventListener("click", function () {
          state.onlyMatches = !state.onlyMatches;
          render();
        });
      }
      if (resetEl) {
        resetEl.addEventListener("click", function () {
          state.heightCm = "176";
          state.weightKg = "73";
          state.onlyMatches = false;
          render();
        });
      }
      if (openAddEl) {
        openAddEl.addEventListener("click", function () {
          state.showAddModal = true;
          state.submitError = null;
          render();
        });
      }

      var photoNodes = shadow.querySelectorAll("[data-photo]");
      for (var k = 0; k < photoNodes.length; k++) {
        photoNodes[k].addEventListener("click", function (ev) {
          var el = ev.currentTarget;
          state.lightboxPhoto = {
            url: el.getAttribute("data-photo"),
            caption: el.getAttribute("data-caption") || "",
          };
          render();
        });
      }

      var closeModal = shadow.getElementById("fp-close-modal");
      var modalBg = shadow.getElementById("fp-modal");
      if (closeModal) {
        closeModal.addEventListener("click", function () {
          state.lightboxPhoto = null;
          render();
        });
      }
      if (modalBg) {
        modalBg.addEventListener("click", function (ev) {
          if (ev.target === modalBg) {
            state.lightboxPhoto = null;
            render();
          }
        });
      }

      var closeAdd = shadow.getElementById("fp-close-add");
      var cancelAdd = shadow.getElementById("fp-cancel-add");
      var addModalBg = shadow.getElementById("fp-add-modal");
      var addForm = shadow.getElementById("fp-add-form");

      if (closeAdd) {
        closeAdd.addEventListener("click", function () {
          state.showAddModal = false;
          render();
        });
      }
      if (cancelAdd) {
        cancelAdd.addEventListener("click", function () {
          state.showAddModal = false;
          render();
        });
      }
      if (addModalBg) {
        addModalBg.addEventListener("click", function (ev) {
          if (ev.target === addModalBg) {
            state.showAddModal = false;
            render();
          }
        });
      }
      if (addForm) {
        addForm.addEventListener("submit", function (ev) {
          ev.preventDefault();
          var fd = new FormData(addForm);
          var hRaw = String(fd.get("heightCm") || "").trim();
          var wRaw = String(fd.get("weightKg") || "").trim();
          var payload = {
            productId: product.id,
            authorName: String(fd.get("authorName") || "").trim(),
            rating: Number(fd.get("rating") || 5),
            sizeBought: String(fd.get("sizeBought") || "M"),
            fitFeedback: String(fd.get("fitFeedback") || "True to Size"),
            heightCm: hRaw ? Number(hRaw) : null,
            weightKg: wRaw ? Number(wRaw) : null,
            comment: String(fd.get("comment") || "").trim(),
            photoUrl: String(fd.get("photoUrl") || "").trim() || null,
            source: "widget",
          };

          state.submitting = true;
          state.submitError = null;
          render();

          fetch(origin + "/api/reviews", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
            .then(function (res) {
              return res.json().then(function (json) {
                if (!res.ok || !json.review) {
                  throw new Error(json.error || "Could not submit review");
                }
                return json.review;
              });
            })
            .then(function (savedReview) {
              state.submitting = false;
              state.showAddModal = false;
              state.data.reviews.unshift(savedReview);
              if (savedReview.heightCm && savedReview.weightKg) {
                state.heightCm = String(savedReview.heightCm);
                state.weightKg = String(savedReview.weightKg);
              }
              state.toast = "Thank you! Your fit review is now live.";
              render();
              setTimeout(function () {
                state.toast = null;
                render();
              }, 3500);
            })
            .catch(function (err) {
              state.submitting = false;
              state.submitError =
                err && err.message ? err.message : "Submission failed";
              render();
            });
        });
      }
    }

    render();

    var query = productId
      ? "productId=" + encodeURIComponent(productId)
      : sku
        ? "sku=" + encodeURIComponent(sku)
        : "";
    var apiUrl = origin + "/api/widget" + (query ? "?" + query : "");

    fetch(apiUrl)
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (json) {
        state.loading = false;
        state.data = json;
        render();
      })
      .catch(function (err) {
        state.loading = false;
        state.error = err && err.message ? err.message : "Network error";
        render();
      });
  }

  function scanAndMount() {
    var divTargets = document.querySelectorAll(
      "#fitproof-widget[data-product-id], #fitproof-widget[data-sku], [data-fitproof-widget][data-product-id]"
    );

    if (divTargets.length > 0) {
      for (var i = 0; i < divTargets.length; i++) {
        mountWidget(divTargets[i]);
      }
      return;
    }

    // Legacy fallback: <script src=".../embed.js" data-product-id="..."></script>
    if (
      scriptEl &&
      (scriptEl.getAttribute("data-product-id") ||
        scriptEl.getAttribute("data-sku"))
    ) {
      var hostEl = document.createElement("div");
      hostEl.setAttribute(
        "data-product-id",
        scriptEl.getAttribute("data-product-id") || ""
      );
      hostEl.setAttribute("data-sku", scriptEl.getAttribute("data-sku") || "");
      scriptEl.parentNode.insertBefore(hostEl, scriptEl.nextSibling);
      mountWidget(hostEl);
    }
  }

  window.FitProofEmbed = {
    mount: mountWidget,
    scan: scanAndMount,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", scanAndMount);
  } else {
    scanAndMount();
  }
})();
