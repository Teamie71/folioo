import { MOBILE_PHONE_PATTERN } from './mobilePhone';

/**
 * 휴대폰에서는 항상 모바일 레이아웃만 보이게 한다.
 *
 * 모바일 레이아웃은 768px 미만에서 보이는데, 휴대폰을 가로로 돌리면 폭이 768px을 넘는다.
 * 그때만 화면 폭을 767px로 잡아서 앱과 BUD의 미디어 쿼리가 모두 모바일로 남게 한다.
 * 태블릿은 PC처럼 폭에 따라 바뀐다.
 *
 * 화면이 그려지기 전에 실행하도록 루트 레이아웃의 head에 그대로 넣는다.
 */
export const MOBILE_VIEWPORT_SCRIPT = `(function () {
  if (!${MOBILE_PHONE_PATTERN}.test(navigator.userAgent)) return;

  var viewport = document.createElement('meta');
  viewport.name = 'viewport';

  function update() {
    var orientation = window.screen.orientation;
    var isLandscape = orientation
      ? orientation.type.indexOf('landscape') === 0
      : Math.abs(window.orientation) === 90;
    var width = Math[isLandscape ? 'max' : 'min'](screen.width, screen.height);
    viewport.content =
      width >= 768 ? 'width=767' : 'width=device-width, initial-scale=1';
  }

  // 여러 개면 마지막 viewport가 적용된다. Next.js가 나중에 추가해도 마지막에 둔다.
  function keepLast() {
    var all = document.head.querySelectorAll('meta[name="viewport"]');
    if (all[all.length - 1] !== viewport) document.head.appendChild(viewport);
  }

  update();
  keepLast();
  new MutationObserver(keepLast).observe(document.head, { childList: true });
  window.addEventListener('orientationchange', update);
  if (window.screen.orientation && window.screen.orientation.addEventListener) {
    window.screen.orientation.addEventListener('change', update);
  }
})();`;
