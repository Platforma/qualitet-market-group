const target = document.getElementById("public-catalog");
if (target) {
  const priceFormat = new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN" });
  fetch("https://shop-qualitetmarket.org/api/public/catalog")
    .then(response => {
      if (!response.ok) throw Error();
      return response.json();
    })
    .then(({ products }) => {
      if (!Array.isArray(products)) throw Error();
      target.replaceChildren();
      if (!products.length) target.textContent = "Brak dostępnych produktów.";
      for (const product of products) {
        const article = document.createElement("article");
        const heading = document.createElement("h3");
        heading.textContent = product.name;
        const price = document.createElement("p");
        price.textContent = priceFormat.format(product.priceGrosze / 100);
        const link = document.createElement("a");
        const url = new URL("https://shop-qualitetmarket.org/#katalog");
        if (typeof product.id === "string" && /^[a-f0-9]{24}$/i.test(product.id)) {
          url.searchParams.set("produkt", product.id);
          link.textContent = "Zobacz produkt w sklepie";
        } else {
          link.textContent = "Przejdź do katalogu";
        }
        link.href = url.href;
        article.append(heading, price, link);
        target.append(article);
      }
    })
    .catch(() => { target.textContent = "Katalog chwilowo niedostępny."; });
}
