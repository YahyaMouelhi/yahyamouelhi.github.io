---
layout: page
icon:   fas fa-user-secret
order:  7
nav_break: true
title:  Whoami
---

<!-- The looping clip behind the whole page (assets/img/plates/loop-whoami.mp4).
     power.js plays it while it is on screen when motion is welcome; otherwise
     the poster stands still. Decorative. -->
<div class="whoami-bg" aria-hidden="true">
  <video muted loop playsinline preload="metadata" poster="{{ '/assets/img/plates/loop-whoami-poster.webp' | relative_url }}" data-loop>
    <source src="{{ '/assets/img/plates/loop-whoami.mp4' | relative_url }}" type="video/mp4">
  </video>
</div>

<!-- Whoami is one terminal. The session below is plain HTML, so the page is
     complete without scripts; assets/js/ym/term.js types it out on arrival,
     then opens a prompt where visitors run the same commands (and a few
     more). Each output block carries data-out: term.js reuses it when its
     command is run again. Outputs are <pre> so the columns survive the
     site's HTML compression. -->
<div class="whoami-page">
<section class="wt" aria-label="Terminal: who Yahya Mouelhi is" data-term>
  <header class="wt__bar">
    <span class="wt__dots" aria-hidden="true"><i></i><i></i><i></i></span>
    <span class="wt__title" translate="no">root@4n7h4r4x: ~</span>
    <span class="wt__tab" aria-hidden="true">bash</span>
  </header>
  <div class="wt__screen" data-term-screen>
    <div class="wt__log" data-term-log translate="no">
      <div class="wt-blk" data-cmd="about">
        <p class="wt-in"><span class="wt-ps">root@4n7h4r4x:~#</span> <span class="wt-cmd">readelf -s libc.so.6 | grep "4n7h4r4x"</span></p>
<pre class="wt-out" data-out="about"><span class="wt-n">  1337:</span><span class="wt-c"> 0000000000133700    14 <b class="wt-t">OBJECT</b>  GLOBAL DEFAULT   16</span> <span class="wt-k">4n7h4r4x_name</span>   <span class="wt-s">"Yahya Mouelhi"</span>
<span class="wt-n">  1338:</span><span class="wt-c"> 0000000000133720     4 <b class="wt-t">OBJECT</b>  GLOBAL DEFAULT   16</span> <span class="wt-k">4n7h4r4x_age</span>    <span class="wt-v">21</span>
<span class="wt-n">  1339:</span><span class="wt-c"> 0000000000133740     8 <b class="wt-t">OBJECT</b>  GLOBAL DEFAULT   16</span> <span class="wt-k">4n7h4r4x_home</span>   <span class="wt-s">"Tunisia"</span>
<span class="wt-n">  1340:</span><span class="wt-c"> 0000000000133760    35 <b class="wt-t">OBJECT</b>  GLOBAL DEFAULT   16</span> <span class="wt-k">4n7h4r4x_role</span>   <span class="wt-s">"Cybersecurity student &amp; CTF player"</span>
<span class="wt-n">  1341:</span><span class="wt-c"> 00000000001337a0    20 <b class="wt-t">OBJECT</b>  GLOBAL DEFAULT   16</span> <span class="wt-k">4n7h4r4x_focus</span>  <span class="wt-s">"binary exploitation"</span>
<span class="wt-n">  1342:</span><span class="wt-c"> 0000000000401337   180 <b class="wt-t wt-t--fn">FUNC</b>    GLOBAL DEFAULT   14</span> <span class="wt-k">4n7h4r4x_about</span>
<span class="wt-bio"><span class="wt-c">        </span>; I break binaries, solve CTF challenges, and write down everything I learn.
<span class="wt-c">        </span>; This site is my public notebook: every writeup explains the <em>why</em>, step by
<span class="wt-c">        </span>; step, so it teaches something instead of just dumping the flag.</span></pre>
      </div>
      <div class="wt-blk" data-cmd="skills">
        <p class="wt-in"><span class="wt-ps">root@4n7h4r4x:~#</span> <span class="wt-cmd">./skills --level</span></p>
<pre class="wt-out" data-out="skills"><span class="wt-k">binary_exploitation</span>  [<span class="wt-bar">█████████</span><span class="wt-bar0">░</span>]  <span class="wt-v">90%</span>  <span class="wt-d">stack · heap · rop · format strings</span>
<span class="wt-k">penetration_testing</span>  [<span class="wt-bar">███████▌</span><span class="wt-bar0">░░</span>]  <span class="wt-v">75%</span>  <span class="wt-d">machines · enumeration · privesc</span></pre>
      </div>
      <div class="wt-blk" data-cmd="links">
        <p class="wt-in"><span class="wt-ps">root@4n7h4r4x:~#</span> <span class="wt-cmd">ls -l ~/links</span></p>
<pre class="wt-out" data-out="links"><span class="wt-d">total 3</span>
<span class="wt-c">lrwxrwxrwx 1 yahya yahya 31 Dec  3 13:37 </span><span class="wt-l">github</span>   -&gt; <a href="https://github.com/yahyamouelhi" target="_blank" rel="noopener noreferrer">https://github.com/yahyamouelhi</a>
<span class="wt-c">lrwxrwxrwx 1 yahya yahya 40 Dec  3 13:37 </span><span class="wt-l">linkedin</span> -&gt; <a href="https://www.linkedin.com/in/yahyamouelhi" target="_blank" rel="noopener noreferrer">https://www.linkedin.com/in/yahyamouelhi</a>
<span class="wt-c">lrwxrwxrwx 1 yahya yahya 35 Dec  3 13:37 </span><span class="wt-l">email</span>    -&gt; <a href="mailto:yahya.mouelhi@edu.isetcom.tn">mailto:yahya.mouelhi@edu.isetcom.tn</a></pre>
      </div>
      <div class="wt-blk" data-cmd="discord">
        <p class="wt-in"><span class="wt-ps">root@4n7h4r4x:~#</span> <span class="wt-cmd">discord --whoami</span></p>
<pre class="wt-out" data-out="discord"><span class="wt-dc">discord</span>  <span class="wt-k">yahyamouelhi</span>  <button type="button" class="wt-copy" data-tcopy="yahyamouelhi">[ copy ]</button></pre>
      </div>
      <div class="wt-blk wt-blk--hint">
<pre class="wt-out"><span class="wt-d">type <b>help</b> for commands, or tap one below.</span></pre>
      </div>
    </div>
    <form class="wt-prompt" data-term-form hidden autocomplete="off">
      <label class="wt-ps" for="wt-input">root@4n7h4r4x:~#</label>
      <input id="wt-input" class="wt-input" type="text" spellcheck="false" autocapitalize="off" autocomplete="off" enterkeyhint="send" aria-label="Type a command">
    </form>
  </div>
  <nav class="wt__keys" aria-label="Commands" data-term-keys hidden>
    <button type="button" data-run="about">about</button>
    <button type="button" data-run="skills">skills</button>
    <button type="button" data-run="links">links</button>
    <button type="button" data-run="discord">discord</button>
    <button type="button" data-run="help">help</button>
    <button type="button" data-run="clear">clear</button>
  </nav>
  <div class="wt__status" aria-hidden="true" translate="no">
    <span><i class="wt-live"></i>online · tunisia</span>
    <span class="wt__status-mid">bash</span>
    <span><span data-clock>--:--:--</span> &nbsp;utf-8</span>
  </div>
</section>
</div>
