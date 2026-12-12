// Typical food groups by dish name. Donors verify the actual recipe.
const index = new Map();
const normalise = name => name.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
  .replace(/[_\s-]+/g,' ').trim();
function add(type,groups,names){
  for(const name of names.split('|')){
    index.set(normalise(name),{type,categories:groups.split(', ')});
  }
}
const meal='Prepared meal', dessert='Dessert', snack='Snack';
add(meal,'Protein','baby back ribs|beef carpaccio|beef tartare|ceviche|chicken curry|chicken wings|crab cakes|deviled eggs|escargots|filet mignon|foie gras|fried calamari|grilled salmon|mussels|omelette|omelet|oysters|peking duck|pork chop|prime rib|sashimi|scallops|steak|tuna tartare|satay|rendang|ayam goreng|fried chicken|chicken|beef|fish|egg|eggs|tofu|tempeh|telur');
add(meal,'Grains, Protein, Vegetables','bibimbap|club sandwich|pad thai|pho|spring rolls|mee goreng|char kway teow|nasi goreng kampung');
add(meal,'Grains, Protein','breakfast burrito|dumplings|eggs benedict|french toast|gyoza|hamburger|burger|hot dog|huevos rancheros|lobster roll sandwich|paella|pulled pork sandwich|ramen|shrimp and grits|spaghetti bolognese|sushi|tacos|takoyaki|nasi lemak|chicken rice|hainanese chicken rice|nasi ayam|laksa|curry laksa|chicken fried rice|egg fried rice|roti telur');
add(meal,'Grains, Dairy, Protein','chicken quesadilla|croque madame|lasagna|spaghetti carbonara|cheeseburger');
add(meal,'Grains, Dairy','grilled cheese sandwich|macaroni and cheese|mac and cheese|pizza|ravioli|risotto');
add(meal,'Grains, Vegetables','bruschetta|samosa|vegetable rice|vegetable fried rice|vegetable sandwich');
add(meal,'Grains','fried rice|nasi goreng|rice|white rice|brown rice|nasi putih|roti canai|noodles|pasta|garlic bread|pancakes|waffles');
add(meal,'Vegetables','beet salad|seaweed salad|salad|mixed vegetables|vegetables|vegetable soup');
add(meal,'Vegetables, Dairy','caesar salad|caprese salad|greek salad|poutine');
add(meal,'Vegetables, Protein','hot and sour soup|miso soup|falafel');
add(meal,'Vegetables, Grains','french onion soup|gnocchi');
add(meal,'Protein, Dairy','clam chowder|lobster bisque');
add(meal,'Protein, Vegetables','fish and chips');
add(snack,'Protein','edamame|hummus|peanuts|nuts');
add(snack,'Dairy','cheese plate|cheese|yogurt|yoghurt');
add(snack,'Grains, Dairy','nachos');
add(snack,'Vegetables','onion rings|french fries|guacamole');
add(dessert,'Grains, Fruit','apple pie|strawberry shortcake');
add(dessert,'Grains','baklava|beignets|carrot cake|chocolate cake|churros|cup cakes|cupcakes|donuts|red velvet cake');
add(dessert,'Grains, Dairy','bread pudding|cannoli|cheesecake|tiramisu');
add(dessert,'Dairy','chocolate mousse|creme brulee|frozen yogurt|ice cream|panna cotta');
add(dessert,'Other','macarons');
add('Fresh produce','Fruit','apple|apples|green apples|banana|bananas|orange|oranges|mango|mangoes|watermelon|grapes|pineapple|papaya|pear|pears|fruit|mixed fruit|buah|pisang|epal');
add('Fresh produce','Vegetables','tomato|tomatoes|cherry tomatoes|bok choy|sawi|kailan|carrot|carrots|broccoli|spinach|lettuce|cucumber|cucumbers|potatoes|sayur');
add('Bakery','Grains','bread|packaged bread|sliced bread|white bread|wholemeal bread|whole wheat bread|roti|bun|buns');
add('Beverage','Dairy','milk|fresh milk|chocolate milk|susu');
add('Beverage','Protein','soy milk|soya milk');
add('Beverage','Fruit','fruit juice|orange juice|apple juice');

export function mapFood(name){
  const match=index.get(normalise(name));
  return match ? {type:match.type,categories:[...match.categories]} : {type:'',categories:[]};
}
