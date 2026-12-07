(function() {
    'use strict';

    document.addEventListener('DOMContentLoaded', function() {

        // === Swiper 初始化（含导航箭头） ===
        var swiperContainer = document.querySelector('.home-posters-container');
        if (swiperContainer && typeof Swiper !== 'undefined') {
            new Swiper('.home-posters-container', {
                loop: true,
                autoplay: { delay: 4000, disableOnInteraction: false },
                pagination: { el: '.swiper-pagination', clickable: true },
                navigation: {
                    nextEl: '.swiper-button-next',
                    prevEl: '.swiper-button-prev'
                }
            });
        }

        // === 筛选分类功能（DocumentFragment + URL联动） ===
        var filterButtons = document.querySelectorAll('.apps-exhibition-filter .filter-btn');
        var appItems = document.querySelectorAll('.apps-exhibition-item');
        var appsList = document.querySelector('.apps-exhibition-list');

        // 禁用应用图标本身的点击/触摸行为，避免触发卡片点击或打开行为（适用于桌面和移动）
        var appIconSelectors = '.app-icon-img, .app-icon-wrapper';
        var appIcons = document.querySelectorAll(appIconSelectors);
        if (appIcons && appIcons.length) {
            appIcons.forEach(function(icon) {
                ['click', 'pointerdown', 'touchstart'].forEach(function(eventName) {
                    icon.addEventListener(eventName, function(e) {
                        e.stopPropagation();
                        if (eventName === 'click') {
                            e.preventDefault();
                        }
                    }, { passive: false });
                });
            });
        }

        // 捕获阶段在 document 上拦截位于图标区域的事件，优先于其他委托或第三方脚本，彻底阻止图片预览/放大逻辑
        ['click', 'pointerdown', 'touchstart'].forEach(function(evt) {
            document.addEventListener(evt, function(e) {
                try {
                    if (e.target && e.target.closest && e.target.closest('.app-icon-wrapper, .app-icon-img')) {
                        e.preventDefault && e.preventDefault();
                        e.stopImmediatePropagation && e.stopImmediatePropagation();
                        e.stopPropagation && e.stopPropagation();
                        return;
                    }
                } catch (err) {
                    // ignore
                }
            }, true); // use capture to run before other handlers
        });

        if (filterButtons.length > 0 && appItems.length > 0) {

            // 将激活的筛选按钮滚动到可视区域（桌面与移动端通用）
            function scrollActiveFilterIntoView(activeBtn) {
                var scrollWrap = activeBtn.closest('.filter-scroll');
                if (!scrollWrap) return;

                var wrapRect = scrollWrap.getBoundingClientRect();
                var btnRect = activeBtn.getBoundingClientRect();
                var target = scrollWrap.scrollLeft + (btnRect.left - wrapRect.left)
                    - (wrapRect.width / 2) + (btnRect.width / 2);

                scrollWrap.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
            }

            // === 筛选栏单行横向滚动导航（箭头仅在内容溢出时显示） ===
            var filterScrollWrap = document.querySelector('.apps-exhibition-filter .filter-scroll');
            var filterNavPrev = document.querySelector('.apps-exhibition-filter .filter-nav-prev');
            var filterNavNext = document.querySelector('.apps-exhibition-filter .filter-nav-next');

            function updateFilterNav() {
                if (!filterScrollWrap) return;
                var hasOverflow = (filterScrollWrap.scrollWidth - filterScrollWrap.clientWidth) > 1;
                if (filterNavPrev) filterNavPrev.classList.toggle('is-visible', hasOverflow);
                if (filterNavNext) filterNavNext.classList.toggle('is-visible', hasOverflow);
            }

            function scrollFilterBy(direction) {
                if (!filterScrollWrap) return;
                var step = Math.max(filterScrollWrap.clientWidth * 0.8, 120);
                filterScrollWrap.scrollBy({ left: direction * step, behavior: 'smooth' });
            }

            if (filterNavPrev) {
                filterNavPrev.addEventListener('click', function() { scrollFilterBy(-1); });
            }
            if (filterNavNext) {
                filterNavNext.addEventListener('click', function() { scrollFilterBy(1); });
            }

            if (filterScrollWrap) {
                filterScrollWrap.addEventListener('scroll', updateFilterNav, { passive: true });

                // 桌面端：鼠标滚轮在筛选栏上时转为横向滚动；
                // 已滚到两端时不再拦截，让页面正常纵向滚动，避免影响阅读
                filterScrollWrap.addEventListener('wheel', function(e) {
                    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;

                    var maxScroll = filterScrollWrap.scrollWidth - filterScrollWrap.clientWidth;
                    if (maxScroll <= 1) return;

                    var atStart = filterScrollWrap.scrollLeft <= 0;
                    var atEnd = filterScrollWrap.scrollLeft >= maxScroll - 1;
                    if ((e.deltaY < 0 && atStart) || (e.deltaY > 0 && atEnd)) return;

                    e.preventDefault();
                    filterScrollWrap.scrollLeft = Math.max(0, Math.min(maxScroll, filterScrollWrap.scrollLeft + e.deltaY));
                }, { passive: false });
            }

            window.addEventListener('resize', updateFilterNav);
            window.addEventListener('load', updateFilterNav);
            setTimeout(updateFilterNav, 300);

            // 构建 id -> DOM 映射
            var itemsById = {};
            appItems.forEach(function(item) {
                var id = item.getAttribute('data-id');
                if (id) itemsById[id] = item;
            });

            function filterByCategory(btn, isInitial) {
                var selectedCategory = btn.getAttribute('data-category');
                var orderStr = btn.getAttribute('data-order') || '';
                var orderIds = orderStr ? orderStr.split(',').map(function(s) { return s.trim(); }) : [];

                // 更新按钮激活状态
                filterButtons.forEach(function(b) { b.classList.remove('active'); });
                btn.classList.add('active');
                scrollActiveFilterIntoView(btn);

                // URL 联动（初次加载时不向浏览器历史 pushState）
                if (!isInitial) {
                    var url = new URL(window.location);
                    if (selectedCategory === '__all__') {
                        url.searchParams.delete('category');
                    } else {
                        url.searchParams.set('category', selectedCategory);
                    }
                    history.pushState(null, '', url);
                }

                // 使用 DocumentFragment 批量操作 DOM
                var fragment = document.createDocumentFragment();
                var visibleCount = 0;

                // 移除旧的无结果提示
                var oldNoResults = appsList.querySelector('.no-results-message');
                if (oldNoResults) oldNoResults.remove();

                if (selectedCategory === '__all__') {
                    // "全部"分类：显示所有应用
                    appItems.forEach(function(item) {
                        item.classList.remove('hidden');
                        fragment.appendChild(item);
                        visibleCount++;
                    });
                } else if (orderIds.length > 0) {
                    // 有自定义排序：按排序顺序追加
                    appItems.forEach(function(item) { item.classList.add('hidden'); });

                    orderIds.forEach(function(id) {
                        var item = itemsById[id];
                        if (item) {
                            var cats = (item.getAttribute('data-categories') || '').split(',').map(function(c) { return c.trim(); });
                            if (cats.indexOf(selectedCategory) !== -1) {
                                item.classList.remove('hidden');
                                fragment.appendChild(item);
                                visibleCount++;
                            }
                        }
                    });

                    // 追加不在排序列表中的
                    appItems.forEach(function(item) {
                        var id = item.getAttribute('data-id');
                        if (orderIds.indexOf(id) === -1) {
                            var cats = (item.getAttribute('data-categories') || '').split(',').map(function(c) { return c.trim(); });
                            if (cats.indexOf(selectedCategory) !== -1) {
                                item.classList.remove('hidden');
                                fragment.appendChild(item);
                                visibleCount++;
                            }
                        }
                    });

                    // 把剩余隐藏的也追加回去保持DOM完整
                    appItems.forEach(function(item) {
                        if (item.classList.contains('hidden')) {
                            fragment.appendChild(item);
                        }
                    });
                } else {
                    // 无自定义排序：按原始顺序显示
                    appItems.forEach(function(item) {
                        var cats = (item.getAttribute('data-categories') || '').split(',').map(function(c) { return c.trim(); });
                        if (cats.indexOf(selectedCategory) !== -1) {
                            item.classList.remove('hidden');
                            visibleCount++;
                        } else {
                            item.classList.add('hidden');
                        }
                        fragment.appendChild(item);
                    });
                }

                // 一次性将 fragment 插入 DOM
                appsList.appendChild(fragment);

                // 无结果精致空状态提示
                if (visibleCount === 0) {
                    var noResultsMsg = document.createElement('div');
                    noResultsMsg.className = 'no-results-message ae-empty-state';
                    noResultsMsg.innerHTML = '<svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="#94a3b8" stroke-width="1.5"><circle cx="12" cy="12" r="9"/><line x1="9" y1="10" x2="9.01" y2="10"/><line x1="15" y1="10" x2="15.01" y2="10"/><path d="M9.5 15.5a3.5 3.5 0 0 1 5 0"/></svg>';
                    var noResultsText = document.createElement('p');
                    noResultsText.textContent = (typeof appsExhibitionFront !== 'undefined' && appsExhibitionFront.noResults) ? appsExhibitionFront.noResults : '该分类下暂无应用。';
                    noResultsMsg.appendChild(noResultsText);
                    appsList.appendChild(noResultsMsg);
                }
            }

            // 绑定点击事件
            filterButtons.forEach(function(btn) {
                btn.addEventListener('click', function(e) {
                    e.preventDefault();
                    filterByCategory(this, false);
                });
            });

            // 监听浏览器前进/后退
            window.addEventListener('popstate', function() {
                var urlParams = new URLSearchParams(window.location.search);
                var cat = urlParams.get('category');
                var targetBtn = null;

                if (cat) {
                    filterButtons.forEach(function(btn) {
                        if (btn.getAttribute('data-category') === cat) {
                            targetBtn = btn;
                        }
                    });
                } else {
                    filterButtons.forEach(function(btn) {
                        if (btn.getAttribute('data-category') === '__all__') {
                            targetBtn = btn;
                        }
                    });
                }

                if (targetBtn) {
                    filterByCategory(targetBtn, true);
                } else if (filterButtons.length > 0) {
                    filterByCategory(filterButtons[0], true);
                }
            });

            // 页面加载时：根据URL参数或默认激活分类
            var urlParams = new URLSearchParams(window.location.search);
            var initialCategory = urlParams.get('category');
            var activeBtn = null;

            if (initialCategory) {
                filterButtons.forEach(function(btn) {
                    if (btn.getAttribute('data-category') === initialCategory) {
                        activeBtn = btn;
                    }
                });
            }

            if (!activeBtn) {
                activeBtn = document.querySelector('.apps-exhibition-filter .filter-btn.active');
            }

            if (!activeBtn && filterButtons.length > 0) {
                activeBtn = filterButtons[0];
            }

            if (activeBtn) {
                filterByCategory(activeBtn, true);
            }
        }

        // === 移动端：触摸卡片切换下载按钮显示 ===
        if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
            var cards = document.querySelectorAll('.apps-exhibition-item');
            var currentActive = null;

            cards.forEach(function(card) {
                card.addEventListener('click', function(e) {
                    // 如果点击的是下载按钮本身，或点击的是图标区域，不触发卡片展开
                    if (e.target.closest('.download-btn') || e.target.closest('.app-icon-wrapper') || e.target.closest('.app-icon-img')) {
                        return;
                    }

                    if (currentActive === card) {
                        // 再次点击同一张卡片，收起
                        card.classList.remove('touch-active');
                        currentActive = null;
                    } else {
                        // 收起之前的
                        if (currentActive) {
                            currentActive.classList.remove('touch-active');
                        }
                        // 展开当前
                        card.classList.add('touch-active');
                        currentActive = card;
                    }
                });
            });

            // 点击卡片外部收起
            document.addEventListener('click', function(e) {
                if (currentActive && !currentActive.contains(e.target)) {
                    currentActive.classList.remove('touch-active');
                    currentActive = null;
                }
            });
        }
    });
})();
