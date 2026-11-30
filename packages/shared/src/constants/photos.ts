/** Real product photos from Wikimedia Commons (licenses verified via the Commons API). Illustrative only. */
export interface ProductPhoto {
  url: string;
  source: string;
  license: string;
  author: string;
}

export const PRODUCT_PHOTOS: Record<string, ProductPhoto> = {
  'Potatoes': {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c4/Potatoes_2.jpg/330px-Potatoes_2.jpg',
    source: 'https://commons.wikimedia.org/wiki/File:Potatoes_2.jpg',
    license: 'CC BY-SA 3.0',
    author: 'Tiia Monto',
  },
  'Onions': {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/25/Onion_on_White.JPG/330px-Onion_on_White.JPG',
    source: 'https://commons.wikimedia.org/wiki/File:Onion_on_White.JPG',
    license: 'CC BY-SA 3.0',
    author: 'Colin',
  },
  'Tomatoes': {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/89/Tomato_je.jpg/330px-Tomato_je.jpg',
    source: 'https://commons.wikimedia.org/wiki/File:Tomato_je.jpg',
    license: 'CC BY-SA 3.0',
    author: 'Softeis',
  },
  'Cucumbers': {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e9/Cucumber_from_Denmark.jpg/330px-Cucumber_from_Denmark.jpg',
    source: 'https://commons.wikimedia.org/wiki/File:Cucumber_from_Denmark.jpg',
    license: 'CC0',
    author: 'WiseMan42',
  },
  'Carrots': {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a2/Vegetable-Carrot-Bundle-wStalks.jpg/330px-Vegetable-Carrot-Bundle-wStalks.jpg',
    source: 'https://commons.wikimedia.org/wiki/File:Vegetable-Carrot-Bundle-wStalks.jpg',
    license: 'Public domain',
    author: 'Evan-Amos',
  },
  'Cabbage': {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e6/Brassica_oleracea_2011_G1.jpg/330px-Brassica_oleracea_2011_G1.jpg',
    source: 'https://commons.wikimedia.org/wiki/File:Brassica_oleracea_2011_G1.jpg',
    license: 'Public domain',
    author: 'George Chernilevsky',
  },
  'Apples': {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/15/Red_Apple.jpg/330px-Red_Apple.jpg',
    source: 'https://commons.wikimedia.org/wiki/File:Red_Apple.jpg',
    license: 'CC BY 2.0',
    author: 'Abhijit Tembhekar from Mumbai, India',
  },
  'Bananas': {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/aa/Bananas_%28white_background%29.jpg/330px-Bananas_%28white_background%29.jpg',
    source: 'https://commons.wikimedia.org/wiki/File:Bananas_(white_background).jpg',
    license: 'CC BY 2.0',
    author: 'Justus Blümer from Deutschland',
  },
  'Rice': {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4b/Thai_jasmine_rice_uncooked.jpg/330px-Thai_jasmine_rice_uncooked.jpg',
    source: 'https://commons.wikimedia.org/wiki/File:Thai_jasmine_rice_uncooked.jpg',
    license: 'CC BY-SA 3.0',
    author: 'Takeaway',
  },
  'Lentils': {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2a/Red_lentils_%281%29.jpg/330px-Red_lentils_%281%29.jpg',
    source: 'https://commons.wikimedia.org/wiki/File:Red_lentils_(1).jpg',
    license: 'CC0',
    author: 'Fumikas Sagisavas',
  },
  'Beans': {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/93/Phaseolus_vulgaris_white_beans%2C_witte_boon.jpg/330px-Phaseolus_vulgaris_white_beans%2C_witte_boon.jpg',
    source: 'https://commons.wikimedia.org/wiki/File:Phaseolus_vulgaris_white_beans,_witte_boon.jpg',
    license: 'CC BY-SA 3.0',
    author: 'Rasbak',
  },
  'Pasta': {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/bc/Rotini_%283581597180%29.jpg/330px-Rotini_%283581597180%29.jpg',
    source: 'https://commons.wikimedia.org/wiki/File:Rotini_(3581597180).jpg',
    license: 'CC BY 2.0',
    author: 'Andrew_Writer from UK',
  },
  'Flour': {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/64/All-Purpose_Flour_%284107895947%29.jpg/330px-All-Purpose_Flour_%284107895947%29.jpg',
    source: 'https://commons.wikimedia.org/wiki/File:All-Purpose_Flour_(4107895947).jpg',
    license: 'CC BY-SA 2.0',
    author: 'Veganbaking.net from USA',
  },
  'Sugar': {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/31/Sugar_on_a_blue_plate_%28close_up%29.jpg/330px-Sugar_on_a_blue_plate_%28close_up%29.jpg',
    source: 'https://commons.wikimedia.org/wiki/File:Sugar_on_a_blue_plate_(close_up).jpg',
    license: 'CC BY-SA 3.0',
    author: 'User:Lcarsdata',
  },
  'Sunflower Oil': {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/08/Sunflower_oil_and_sunflower.jpg/330px-Sunflower_oil_and_sunflower.jpg',
    source: 'https://commons.wikimedia.org/wiki/File:Sunflower_oil_and_sunflower.jpg',
    license: 'CC BY 4.0',
    author: 'torange.biz',
  },
  'Milk': {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/Glass_of_Milk_%2833657535532%29.jpg/330px-Glass_of_Milk_%2833657535532%29.jpg',
    source: 'https://commons.wikimedia.org/wiki/File:Glass_of_Milk_(33657535532).jpg',
    license: 'CC BY 2.0',
    author: 'NIAID',
  },
  'Butter': {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0d/Butter_and_Knive.jpg/330px-Butter_and_Knive.jpg',
    source: 'https://commons.wikimedia.org/wiki/File:Butter_and_Knive.jpg',
    license: 'CC0',
    author: 'Julikalucky',
  },
  'Eggs': {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/12/6-Pack-Chicken-Eggs.jpg/330px-6-Pack-Chicken-Eggs.jpg',
    source: 'https://commons.wikimedia.org/wiki/File:6-Pack-Chicken-Eggs.jpg',
    license: 'Public domain',
    author: 'Evan-Amos',
  },
  'Chicken': {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f5/Whole_raw_chicken_-_Japan_Dec_22_2019.jpeg/330px-Whole_raw_chicken_-_Japan_Dec_22_2019.jpeg',
    source: 'https://commons.wikimedia.org/wiki/File:Whole_raw_chicken_-_Japan_Dec_22_2019.jpeg',
    license: 'CC BY 4.0',
    author: 'Nesnad',
  },
  'Salt': {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/78/Salt_shaker_on_white_background.jpg/330px-Salt_shaker_on_white_background.jpg',
    source: 'https://commons.wikimedia.org/wiki/File:Salt_shaker_on_white_background.jpg',
    license: 'CC BY 2.0',
    author: 'Dubravko Sorić SoraZG on Flickr',
  },
};
