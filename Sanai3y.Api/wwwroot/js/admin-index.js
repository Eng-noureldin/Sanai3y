// Sanai3y.Api/wwwroot/js/admin-index.js
// Admin dashboard: GET admin/stats (AdminStatsDto) shown as simple counters.
//
// Built to accept whatever shape the DTO ends up with:
//   - flat numbers            { totalUsers: 12 }
//   - numeric strings         { totalUsers: "12" }
//   - one level of grouping   { requestsByStatus: { Open: 3, Completed: 5 } }
//   - lists of name + count   { requestsByStatus: [ { status: "Open", count: 3 } ] }
// Labels: LABELS (exact field), then the group's enum map (GROUPS) for children, then the raw field name.
// Fields that have no label are listed once in the browser console ("admin stats: fields without a label")
// so they can be added to LABELS after the first run against the real API.
(function () {
  'use strict';

  var esc = SanaiUi.escapeHtml;
  var box = document.getElementById('stats');

  // Field name (camelCase, as the API sends it) -> Arabic label. For a grouped child use 'group.child'.
  var LABELS = {
    totalUsers: 'كل المستخدمين', usersCount: 'كل المستخدمين',
    customers: 'العملاء', customersCount: 'العملاء', totalCustomers: 'العملاء',
    workers: 'الصنايعية', workersCount: 'الصنايعية', totalWorkers: 'الصنايعية',
    approvedWorkers: 'صنايعية موثّقون',
    pendingWorkers: 'بانتظار التوثيق', pendingVerifications: 'بانتظار التوثيق', pendingWorkersCount: 'بانتظار التوثيق',
    blockedUsers: 'مستخدمون محظورون',
    totalRequests: 'كل الطلبات', requestsCount: 'كل الطلبات',
    openRequests: 'طلبات مفتوحة', agreedRequests: 'طلبات تم الاتفاق عليها',
    completedRequests: 'طلبات مكتملة', cancelledRequests: 'طلبات ملغاة', expiredRequests: 'طلبات منتهية',
    totalQuotes: 'كل العروض', quotesCount: 'كل العروض',
    totalReviews: 'كل التقييمات', reviewsCount: 'كل التقييمات', hiddenReviews: 'تقييمات مخفية',
    averageRating: 'متوسط التقييم', avgRating: 'متوسط التقييم'
  };

  // Group field -> enum kind in ui.js, used to translate the child names (Open -> مفتوح).
  var GROUPS = {
    requestsByStatus: 'request', requestStatuses: 'request', requests: 'request',
    usersByRole: 'role', roles: 'role',
    workersByVerification: 'verification', verification: 'verification',
    quotesByStatus: 'quote', quoteStatuses: 'quote'
  };

  var unlabeled = [];

  function isNum(v) { return (typeof v === 'number' && isFinite(v)) || (typeof v === 'string' && v.trim() !== '' && isFinite(Number(v))); }
  function fmt(v) { return new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 }).format(Number(v)); }

  function labelFor(key) {
    if (LABELS[key]) return LABELS[key];
    unlabeled.push(key);
    return key;
  }
  function childLabel(group, child) {
    if (LABELS[group + '.' + child]) return LABELS[group + '.' + child];
    var kind = GROUPS[group];
    if (kind && SanaiUi.enumName(kind, child)) return SanaiUi.enumLabel(kind, child);
    if (LABELS[child]) return LABELS[child];
    unlabeled.push(group + '.' + child);
    return child;
  }

  // Turns the DTO into [{ key, label, value }] whatever its shape.
  function flatten(stats) {
    var out = [];
    Object.keys(stats || {}).forEach(function (key) {
      var v = stats[key];
      if (isNum(v)) {
        out.push({ key: key, label: labelFor(key), value: v });
      } else if (Array.isArray(v)) {
        v.forEach(function (item) {
          if (!item || typeof item !== 'object') return;
          var name = item.name !== undefined ? item.name : (item.status !== undefined ? item.status : (item.key !== undefined ? item.key : item.label));
          var value = item.count !== undefined ? item.count : item.value;
          if (name !== undefined && isNum(value)) out.push({ key: key + '.' + name, label: childLabel(key, name), value: value });
        });
      } else if (v && typeof v === 'object') {
        Object.keys(v).forEach(function (child) {
          if (isNum(v[child])) out.push({ key: key + '.' + child, label: childLabel(key, child), value: v[child] });
        });
      }
    });
    return out;
  }

  // The pending-workers counter feeds the badge on the "worker verification" card.
  function pendingCount(entries) {
    var hit = entries.filter(function (e) { return /pending/i.test(e.key) && /(worker|verif)/i.test(e.key); })[0];
    return hit ? Number(hit.value) : 0;
  }

  async function load() {
    SanaiUi.clearError('#stats-error');
    box.innerHTML = '<div class="s3-empty">جارٍ التحميل…</div>';
    try {
      var entries = flatten(await SanaiApi.get('admin/stats'));
      box.innerHTML = entries.length
        ? entries.map(function (e) {
            return '<div class="s3-stat"><span class="s3-stat__value">' + esc(fmt(e.value)) + '</span><span class="s3-stat__label">' + esc(e.label) + '</span></div>';
          }).join('')
        : '<div class="s3-empty">لا توجد إحصاءات لعرضها.</div>';

      var pending = pendingCount(entries);
      document.getElementById('pending-count').innerHTML = pending > 0 ? SanaiUi.pill(String(pending), 'pending') : '';

      if (unlabeled.length && window.console && console.info) {
        console.info('admin stats: fields without a label (add them to LABELS in admin-index.js):', unlabeled);
      }
    } catch (err) {
      box.innerHTML = '<div class="s3-empty">تعذر تحميل الإحصاءات. <button type="button" class="s3-link js-retry">إعادة المحاولة</button></div>';
      SanaiUi.showError('#stats-error', err);
    }
  }

  box.addEventListener('click', function (e) {
    if (e.target.closest('.js-retry')) { unlabeled = []; load(); }
  });

  load();
})();
