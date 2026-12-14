/* 광고 문의 페이지 움직임 — 숫자가 0 부터 오르고, 그래프 막대가 화면에 들어올 때 차오른다.
   움직임 줄이기 설정이거나 IntersectionObserver 가 없으면 아무것도 하지 않는다(HTML 의 끝 값이 그대로 보인다). */
(function () {
  'use strict';
  if (!('IntersectionObserver' in window)) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.documentElement.classList.add('motion');

  function countUp(el) {
    var to = Number(el.getAttribute('data-count'));
    el.style.minWidth = el.offsetWidth + 'px';   // 끝 값의 폭을 잡아 두어 오르는 동안 «명» 이 흔들리지 않게
    var start = null;
    var DUR = 1200;
    function frame(t) {
      if (start === null) start = t;
      var k = Math.min(1, (t - start) / DUR);
      var v = Math.round(to * (1 - Math.pow(1 - k, 3)) / 10) * 10;
      el.textContent = v.toLocaleString('ko-KR');
      if (k < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  var bars = document.querySelectorAll('.chart-svg rect');
  for (var i = 0; i < bars.length; i++) bars[i].style.animationDelay = (i * 0.025) + 's';

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      if (e.target.classList.contains('chart')) e.target.classList.add('in');
      else countUp(e.target);
    });
  }, { threshold: 0.35 });

  var nums = document.querySelectorAll('[data-count]');
  for (var j = 0; j < nums.length; j++) io.observe(nums[j]);
  var chart = document.querySelector('.chart');
  if (chart) io.observe(chart);
})();
