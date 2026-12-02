/* calculators.js – shared logic for all language versions.
 * Each page defines window.PAGE_CONFIG = { locale, currency, t: { ...texts } } before loading this file.
 * The math is identical in every language; only texts, number formatting and currency differ. */
(function () {
    'use strict';

    var C = window.PAGE_CONFIG || { locale: 'en-US', currency: 'USD', t: {} };
    var T = C.t;
    var CURRENCIES = ['HUF', 'EUR', 'USD', 'GBP'];
    var STORAGE_KEY = 'fmp-currency';
    var lastCalculation = null; // re-run after a currency change

    /* ---------- helpers ---------- */
    function el(id) { return document.getElementById(id); }
    function fill(template, n) { return String(template).replace('{n}', n); }

    function currentCurrency() {
        var sel = el('currency');
        return sel ? sel.value : C.currency;
    }
    function decimalsFor(cur) { return cur === 'HUF' ? 0 : 2; }

    function money(x) {
        var cur = currentCurrency(), d = decimalsFor(cur);
        return new Intl.NumberFormat(C.locale, {
            style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol', minimumFractionDigits: d, maximumFractionDigits: d
        }).format(x);
    }
    function num(x, digits) {
        return new Intl.NumberFormat(C.locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(x);
    }
    function currencySymbol(cur) {
        var part = new Intl.NumberFormat(C.locale, { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol' })
            .formatToParts(0).filter(function (p) { return p.type === 'currency'; })[0];
        return part ? part.value : cur;
    }

    // Amount fields accept digits only and show a space as thousands separator (works in every language)
    window.formatNumberInput = function (input) {
        var digits = input.value.replace(/\D/g, '');
        input.value = digits ? digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : '';
    };
    function readAmount(id) {
        var s = el(id).value.replace(/\s/g, '');
        return s === '' ? NaN : parseFloat(s);
    }
    function readNumber(id) {
        var s = String(el(id).value).trim();
        return s === '' ? NaN : parseFloat(s);
    }

    /* ---------- currency picker (savings and loan pages) ---------- */
    function updateCurrencyLabels() {
        var sym = currencySymbol(currentCurrency());
        var spans = document.querySelectorAll('.cur');
        for (var i = 0; i < spans.length; i++) spans[i].textContent = sym;
    }
    function initCurrencyPicker() {
        var sel = el('currency');
        if (!sel) return;
        var saved = null;
        try { saved = window.localStorage.getItem(STORAGE_KEY); } catch (e) { /* storage unavailable */ }
        sel.value = CURRENCIES.indexOf(saved) >= 0 ? saved : C.currency;
        updateCurrencyLabels();
        sel.addEventListener('change', function () {
            try { window.localStorage.setItem(STORAGE_KEY, sel.value); } catch (e) { /* ignore */ }
            updateCurrencyLabels();
            if (lastCalculation) lastCalculation();
        });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initCurrencyPicker);
    else initCurrencyPicker();

    function typesetMath() { if (window.MathJax && window.MathJax.typeset) window.MathJax.typeset(); }

    /* =====================================================================
     * 1. LOAN CALCULATOR (annuity)
     * ===================================================================== */
    window.calculateLoan = function () {
        var amount = readAmount('loan-amount');
        var rate = readNumber('interest-rate');
        var years = readNumber('loan-years');

        if (isNaN(amount) || amount <= 0) { alert(T.errAmount); return; }
        if (isNaN(rate) || rate < 0) { alert(T.errRate); return; }
        if (isNaN(years) || years <= 0) { alert(T.errYears); return; }

        var n = Math.round(years * 12);
        if (n < 1) { alert(T.errYears); return; }

        var monthly, total, interest;
        if (rate === 0) {
            monthly = amount / n;
        } else {
            var r = rate / 100 / 12;
            monthly = amount * (r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
        }
        total = monthly * n;
        interest = total - amount;

        var box = el('loan-result');
        var oldSchedule = box.querySelector('details.schedule');
        var scheduleOpen = oldSchedule ? oldSchedule.open : false; // keep it open across re-calculations
        box.style.display = 'block';
        box.innerHTML =
            '<strong>' + T.monthly + ':</strong> <span class="big-value">' + money(monthly) + '</span>' +
            '<div class="result-details">' +
            T.total + ': ' + money(total) + '<br>' +
            T.interest + ': ' + money(interest) +
            '</div>' +
            scheduleHtml(amount, rate / 100 / 12, monthly, n, scheduleOpen);
        lastCalculation = window.calculateLoan;
        typesetMath();
    };

    // Year-by-year amortization schedule (the last row may cover a partial year)
    function scheduleHtml(amount, r, payment, n, open) {
        var rows = '', balance = amount, year = 0;
        var sumPaid = 0, sumInterest = 0, sumPrincipal = 0;
        for (var start = 0; start < n; start += 12) {
            var paid = 0, interestPart = 0, principalPart = 0;
            for (var m = start; m < Math.min(start + 12, n); m++) {
                var i = balance * r;
                var principal = payment - i;
                if (m === n - 1) principal = balance;            // last payment clears rounding residue
                interestPart += i; principalPart += principal; paid += i + principal;
                balance -= principal;
            }
            year++;
            if (Math.abs(balance) < 0.005) balance = 0;
            sumPaid += paid; sumInterest += interestPart; sumPrincipal += principalPart;
            rows += '<tr><td>' + year + '</td><td>' + money(paid) + '</td><td>' + money(interestPart) +
                    '</td><td>' + money(principalPart) + '</td><td>' + money(balance) + '</td></tr>';
        }
        return '<details class="schedule"' + (open ? ' open' : '') + '><summary>' + T.schedule + '</summary>' +
            '<div class="table-scroll"><table class="data-table schedule-table">' +
            '<thead><tr><th>' + T.colYear + '</th><th>' + T.colPaid + '</th><th>' + T.colInterest + '</th><th>' +
            T.colPrincipal + '</th><th>' + T.colBalance + '</th></tr></thead><tbody>' + rows + '</tbody>' +
            '<tfoot><tr><td>' + T.colTotal + '</td><td>' + money(sumPaid) + '</td><td>' + money(sumInterest) +
            '</td><td>' + money(sumPrincipal) + '</td><td></td></tr></tfoot></table></div></details>';
    }

    /* =====================================================================
     * 2. COMPOUND INTEREST / SAVINGS (monthly compounding, monthly deposits)
     * ===================================================================== */
    var growthChart = null;

    function yearLabel(y) {
        if (y === 0) return T.start;
        if (Number.isInteger(y)) return fill(T.yearN, y);
        return fill(T.yearsFrac, new Intl.NumberFormat(C.locale, { maximumFractionDigits: 2 }).format(y));
    }

    window.calculateInterest = function () {
        var P = readAmount('principal');
        var M = readAmount('monthly');
        var ratePct = readNumber('rate');
        var years = readNumber('years');
        var atStart = el('beginning').checked;

        if (isNaN(P) || P < 0) P = 0;
        if (isNaN(M) || M < 0) M = 0;
        if (P === 0 && M === 0) { alert(T.errAmounts); return; }
        if (isNaN(ratePct) || ratePct < 0) { alert(T.errRate); return; }
        if (isNaN(years) || years <= 0) { alert(T.errYears); return; }

        var months = Math.round(years * 12); // fractional years work: 2.5 years = 30 months
        if (months < 1) { alert(T.errMonth); return; }

        var R = ratePct / 100, i = R / 12;
        function valueAfter(m) {
            if (R === 0) return P + M * m;
            var factor = Math.pow(1 + i, m);
            var annuity = M * (factor - 1) / i;
            if (atStart) annuity *= (1 + i); // annuity due (payment at the start of the month)
            return P * factor + annuity;
        }

        var finalValue = valueAfter(months);
        var invested = P + M * months;

        // Year-end points plus a closing point when the horizon is not a whole number of years
        var points = [];
        for (var m = 0; m <= months; m += 12) points.push(m);
        if (points[points.length - 1] !== months) points.push(months);

        var titles = [], total = [], paidIn = [];
        points.forEach(function (m) {
            var y = m / 12;
            if (m === 0) titles.push(T.start + ' – ' + T.titleStart);
            else if (m % 12 === 0) titles.push(yearLabel(y) + ' – ' + T.titleYearEnd);
            else titles.push(yearLabel(y) + ' – ' + T.titlePeriodEnd);
            total.push({ x: y, y: valueAfter(m) });
            paidIn.push({ x: y, y: P + M * m });
        });

        el('result').style.display = 'block';
        el('final-amount').textContent = money(finalValue);
        el('total-invested').textContent = money(invested);
        el('total-interest').textContent = money(finalValue - invested);

        el('chart-wrapper').style.display = 'block';
        drawChart(total, paidIn, titles, months / 12);
        lastCalculation = window.calculateInterest;
        typesetMath();
    };

    function drawChart(total, paidIn, titles, totalYears) {
        if (typeof Chart === 'undefined') return; // chart library failed to load; numbers are still shown
        if (growthChart) growthChart.destroy();
        var axisNumber = new Intl.NumberFormat(C.locale, { maximumFractionDigits: 0 });

        growthChart = new Chart(el('growthChart').getContext('2d'), {
            type: 'line',
            data: {
                datasets: [
                    { label: T.dsTotal, data: total, borderColor: '#10b981', backgroundColor: 'rgba(16, 185, 129, 0.2)', fill: true, tension: 0.4 },
                    { label: T.dsInvested, data: paidIn, borderColor: '#3b82f6', backgroundColor: 'rgba(59, 130, 246, 0.1)', fill: true, borderDash: [5, 5], tension: 0.4 }
                ]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: { labels: { color: 'white' } },
                    tooltip: {
                        mode: 'index',
                        intersect: false,
                        callbacks: {
                            title: function (ctx) { return titles[ctx[0].dataIndex]; },
                            label: function (ctx) { return ctx.dataset.label + ': ' + money(ctx.parsed.y); }
                        }
                    }
                },
                scales: {
                    x: {
                        type: 'linear', min: 0, max: totalYears,
                        ticks: {
                            color: '#cbd5e1',
                            callback: function (v) { return (Number.isInteger(v) || v === totalYears) ? yearLabel(v) : ''; }
                        },
                        grid: { color: '#334155' }
                    },
                    y: {
                        ticks: { color: '#cbd5e1', callback: function (v) { return axisNumber.format(v); } },
                        grid: { color: '#334155' }
                    }
                }
            }
        });
    }

    /* =====================================================================
     * 3. BLACK-SCHOLES (European options, no dividends)
     * ===================================================================== */
    // Standard normal CDF – Abramowitz & Stegun 26.2.17 (max. abs. error ≈ 7.5e-8)
    function cnd(x) {
        var a1 = 0.31938153, a2 = -0.356563782, a3 = 1.781477937, a4 = -1.821255978, a5 = 1.330274429;
        var L = Math.abs(x), k = 1 / (1 + 0.2316419 * L);
        var w = 1 - 1 / Math.sqrt(2 * Math.PI) * Math.exp(-L * L / 2) *
            (a1 * k + a2 * k * k + a3 * Math.pow(k, 3) + a4 * Math.pow(k, 4) + a5 * Math.pow(k, 5));
        return x < 0 ? 1 - w : w;
    }
    function safeCND(x) { return x > 8 ? 1 : (x < -8 ? 0 : cnd(x)); }
    function pdf(x) { return Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI); }

    window.calculateBS = function () {
        var S = readNumber('S'), K = readNumber('K'), T_ = readNumber('T');
        var volPct = readNumber('v'), ratePct = readNumber('r');

        if (![S, K, T_, volPct, ratePct].every(Number.isFinite)) { alert(T.errInvalid); return; }
        if (S <= 0 || K <= 0) { alert(T.errPositive); return; }
        if (T_ <= 0) { alert(T.errTime); return; }
        if (volPct <= 0) { alert(T.errVol); return; }

        var v = volPct / 100, r = ratePct / 100, sqrtT = Math.sqrt(T_);
        var d1 = (Math.log(S / K) + (r + v * v / 2) * T_) / (v * sqrtT);
        var d2 = d1 - v * sqrtT;
        var df = Math.exp(-r * T_), pd1 = pdf(d1);

        // Math.max(0, ...) removes tiny negative rounding errors for deep ITM/OTM options
        var call = Math.max(0, S * safeCND(d1) - K * df * safeCND(d2));
        var put = Math.max(0, K * df * safeCND(-d2) - S * safeCND(-d1));

        var deltaCall = safeCND(d1), deltaPut = deltaCall - 1;
        var gamma = pd1 / (S * v * sqrtT);
        var vega = S * pd1 * sqrtT / 100;                         // per 1 percentage point of volatility
        var thetaCommon = -(S * pd1 * v) / (2 * sqrtT);
        var thetaCall = (thetaCommon - r * K * df * safeCND(d2)) / 365;   // per calendar day
        var thetaPut = (thetaCommon + r * K * df * safeCND(-d2)) / 365;

        var html = '';
        if (T_ < 0.02) {
            html += '<div class="warning-box"><span>⚠️</span><span>' + fill(T.warnShort, num(T_, 3)) + '</span></div>';
        }
        html +=
            '<div class="price-grid">' +
            '<div class="price-box call"><span class="price-label">' + T.callPrice + '</span><br><span class="price-value">' + num(call, 2) + '</span></div>' +
            '<div class="price-box put"><span class="price-label">' + T.putPrice + '</span><br><span class="price-value">' + num(put, 2) + '</span></div>' +
            '</div>' +
            '<h4 class="greeks-title">' + T.greeks + '</h4>' +
            '<div class="greeks-grid">' +
            '<div class="greek-item"><span class="greek-label">Δ Delta</span>' +
            '<span class="greek-value call">' + num(deltaCall, 4) + '</span> <span class="unit-label">(Call)</span><br>' +
            '<span class="greek-value put">' + num(deltaPut, 4) + '</span> <span class="unit-label">(Put)</span></div>' +
            '<div class="greek-item"><span class="greek-label">Γ Gamma</span>' +
            '<span class="greek-value">' + num(gamma, 5) + '</span></div>' +
            '<div class="greek-item"><span class="greek-label">Θ Theta (' + T.perDay + ')</span>' +
            '<span class="greek-value call">' + num(thetaCall, 4) + '</span> <span class="unit-label">(Call)</span><br>' +
            '<span class="greek-value put">' + num(thetaPut, 4) + '</span> <span class="unit-label">(Put)</span></div>' +
            '<div class="greek-item"><span class="greek-label">ν Vega (' + T.perPoint + ')</span>' +
            '<span class="greek-value">' + num(vega, 4) + '</span></div>' +
            '</div>';

        var box = el('bs-result');
        box.style.display = 'block';
        box.innerHTML = html;
    };

    /* ---------- methodological / educational tabs ---------- */
    function initMethodTabs() {
        var tabBars = document.querySelectorAll('.method-tabs');
        for (var i = 0; i < tabBars.length; i++) {
            (function (bar) {
                var buttons = bar.querySelectorAll('.method-tab-btn');
                for (var j = 0; j < buttons.length; j++) {
                    buttons[j].addEventListener('click', function () {
                        var targetId = this.getAttribute('data-tab');
                        var container = bar.parentElement;
                        var panels = container.querySelectorAll('.method-tab-panel');
                        for (var k = 0; k < buttons.length; k++) {
                            buttons[k].classList.remove('active');
                            buttons[k].setAttribute('aria-selected', 'false');
                        }
                        for (var p = 0; p < panels.length; p++) {
                            panels[p].classList.remove('active');
                        }
                        this.classList.add('active');
                        this.setAttribute('aria-selected', 'true');
                        var target = el(targetId);
                        if (target) target.classList.add('active');
                        typesetMath();
                    });
                }
            })(tabBars[i]);
        }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initMethodTabs);
    else initMethodTabs();

})();
