const SEED = [
  "Hot Chocolate|Bournvita Hot Chocolate:120,Brownie Hot Chocolate:140,Coffee Hot Chocolate:130,Dark Hot Chocolate:150,Hazelnut Hot Chocolate:150,Hot Chocolate:110",
  "Jamun Shots|Jamun Shot:60,Spicy Jamun Shot:70",
  "Regular Thick Shake|Vanilla Thick Shake:130,Strawberry Thick Shake:140",
  "Brownie Thick Shakes|Brownie Thick Shake:170,Oreo Brownie Shake:180",
  "Dry Fruits Thick Shake|Dry Fruits Thick Shake:180,Kesar Pista Shake:190",
  "Chocolate Thick Shakes|Choco Thick Shake:150,Dark Chocolate Shake:170",
  "Fruit Thick Shake|Mango Thick Shake:150,Banana Thick Shake:130",
  "Special Classic Thick Shake|KitKat Thick Shake:170,Oreo Thick Shake:160",
  "Milk Shake|Vanilla Milk Shake:110,Chocolate Milk Shake:120",
  "Waffles|Chocolate Waffle:140,Nutella Waffle:170",
  "Cold Coffee|Cold Coffee:110,Cold Coffee with Ice Cream:150",
  "Hot Brew|Cappuccino:100,Cafe Latte:120",
  "Brownies|Brownie:90,Brownie with Ice Cream:140",
  "Ice Cream|Vanilla Scoop:60,Chocolate Scoop:70",
  "Topping|Extra Choco Sauce:20,Extra Cream:25",
];
export function seed() {
  let id = 1;
  const cats = [], menu = [];
  SEED.forEach((l) => {
    const [c, it] = l.split("|");
    cats.push(c);
    it.split(",").forEach((x) => {
      const [n, p] = x.split(":");
      menu.push({ id: id++, n, c, p: +p, v: 1, off: 0 });
    });
  });
  return { cats, menu, bills: [], held: [], kot: 1, token: 0, tokenDay: "", nid: id, settings: { name: "Dézzerto - Jaipur", addr: "72/24 Patel Marg\nMansarover, Jaipur (Raj.)", ph: "+91 98870-20952", fssai: "22225113000495", cashier: "biller", next: 1, pw: 80, pgh: 0, mt: 2, mb: 8, ml: 3, mr: 3 } };
}
