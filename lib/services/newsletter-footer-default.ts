/**
 * Default HTML fragment for the bottom of a newsletter (featured block + footer +
 * copyright). Stored on Newsletter.footerHtml and pasted into the email body
 * below the items.
 *
 * This is a body fragment, not a full HTML document — when the user reset to
 * default in the editor they get this; when generating a fresh newsletter the
 * generate handler pre-fills with this so the dashboard reflects the design
 * out of the box.
 *
 * Edit freely: inline <style> is supported by major email clients (Apple Mail,
 * Gmail web, Yahoo). Outlook strips some selectors but degrades gracefully.
 */
export const DEFAULT_FOOTER_HTML = `<style>
  .newsletter-wrapper {
    width: 100%;
    background: #eceae2;
    padding: 40px 0;
    font-family: Arial, Helvetica, sans-serif;
  }

  .newsletter-container {
    width: 600px;
    max-width: 90%;
    margin: 0 auto;
    background: #f4f2ec;
    padding: 50px 40px;
    box-sizing: border-box;
    text-align: center;
  }

  .newsletter-container .top-image {
    width: 100%;
    max-width: 360px;
    margin: 0 auto 40px auto;
    display: block;
  }

  .newsletter-container h1 {
    font-size: 24px;
    font-weight: 700;
    color: #212121;
    margin-bottom: 35px;
  }

  .newsletter-container .description {
    max-width: 520px;
    margin: 0 auto;
    text-align: left;
    font-size: 16px;
    line-height: 2;
    color: #212121;
  }

  .newsletter-container .cta-button {
    display: inline-block;
    margin-top: 60px;
    padding: 18px 32px;
    background: #e2dfd5;
    color: #212121;
    text-decoration: none;
    font-weight: 700;
    font-size: 14px;
    letter-spacing: 0.5px;
  }

  .newsletter-container .menu {
    margin-top: 70px;
    display: flex;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 15px;
    font-weight: 700;
    font-size: 15px;
  }

  .newsletter-container .menu a {
    color: #212121;
    text-decoration: none;
  }

  .newsletter-container .divider {
    margin: 30px 0;
    border-top: 2px solid #212121;
  }

  .newsletter-container .social-title {
    font-size: 16px;
    font-weight: 700;
    margin-bottom: 30px;
  }

  .newsletter-container .social-icons {
    margin-bottom: 35px;
  }

  .newsletter-container .social-icons a {
    text-decoration: none;
    color: #212121;
    margin: 0 12px;
    font-size: 20px;
  }

  .newsletter-container .footer-links {
    font-size: 16px;
    font-weight: 700;
    margin-bottom: 20px;
  }

  .newsletter-container .footer-text {
    font-size: 11px;
    color: #212121;
    line-height: 1.8;
  }

  .newsletter-container .footer-bottom {
    margin-top: 10px;
    font-size: 12px;
    font-weight: 700;
  }

  @media only screen and (max-width: 600px) {
    .newsletter-container { padding: 35px 20px; }
    .newsletter-container .description { font-size: 15px; line-height: 1.8; }
    .newsletter-container .menu { justify-content: center; gap: 25px; }
    .newsletter-container h1 { font-size: 22px; }
  }
</style>

<div class="newsletter-wrapper">
  <div class="newsletter-container">

    <img
      src="https://via.placeholder.com/360x200"
      alt="The Key"
      class="top-image"
    />

    <h1>The Key 2024/2025</h1>

    <div class="description">
      The Key, the only publication to print the ranking of the World's Top 100
      Collectors as well as consistently and scrupulously publishing studies
      and articles on topics of great interest to the world of collecting, has
      become something unmissable.
    </div>

    <a href="#" class="cta-button">ORDER YOUR COPY</a>

    <div class="menu">
      <a href="#">News</a>
      <a href="#">Cars</a>
      <a href="#">Events &amp; Tours</a>
      <a href="#">Directories</a>
    </div>

    <div class="divider"></div>

    <div class="social-title">
      Follow us on Social Media for ongoing updates.
    </div>

    <div class="social-icons">
      <a href="#">&#9678;</a>
      <a href="#">f</a>
      <a href="#">in</a>
      <a href="#">&#9654;</a>
    </div>

    <div class="footer-links">
      roarington.com | tcct.com
    </div>

    <div class="footer-text">
      Roarington AG, Pflugstrasse 10, Vaduz, Liechtenstein 9490, Liechtenstein, +423 236 52 22
    </div>

    <div class="footer-bottom">
      Unsubscribe &nbsp; Manage preferences
    </div>

  </div>
</div>`;
