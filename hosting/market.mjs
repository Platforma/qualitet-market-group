export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === "www.qualitet-market.com") {
      url.host = "qualitet-market.com";
      url.port = "";
      url.protocol = "https:";
      return Response.redirect(url.href, 308);
    }
    if (!["GET", "HEAD"].includes(request.method)) {
      return new Response(null, {status: 405, headers: {Allow: "GET, HEAD"}});
    }
    const asset = await env.ASSETS.fetch(request);
    const response = new Response(asset.body, asset);
    response.headers.set("X-Content-Type-Options", "nosniff");
    return response;
  }
};
