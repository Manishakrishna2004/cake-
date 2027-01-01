export interface GalleryPhoto {
  id: string;
  title: string;
  category: 'Customized Cakes';
  /** Optimized WebP thumbnail used in the responsive gallery grid for fast loading. */
  thumbnailSrc: string;
  /** Untouched high-resolution original image loaded in the full-size lightbox viewer. */
  originalSrc: string;
  alt: string;
  width: number;
  height: number;
}

export const GALLERY_CATEGORY = 'Customized Cakes' as const;

/**
 * Authentic Cake+ customized cake photographs.
 * Additional enhanced photos from the upcoming PDF can be appended directly to this array.
 */
export const CUSTOMIZED_CAKE_GALLERY: GalleryPhoto[] = [
  {
    id: 'cake-01',
    title: 'Floral Meadow 2nd Birthday Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-01.webp',
    originalSrc:
      '/assets/aistudio/708451063_17967812013109461_1354455082751610677_n_26150c62.jpg',
    alt: 'Cake+ sky-blue floral meadow customized 2nd birthday cake with pink and yellow buttercream roses',
    width: 1440,
    height: 1440,
  },
  {
    id: 'cake-02',
    title: 'Classic Gold & Ivory Birthday Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-02.webp',
    originalSrc:
      '/assets/aistudio/716410021_17969947374109461_5920277979791157484_n_4c4a36c6.jpg',
    alt: 'Cake+ cream and gold customized birthday cake for Dad with fondant spheres and topper',
    width: 443,
    height: 590,
  },
  {
    id: 'cake-03',
    title: 'Minnie Mouse First Birthday Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-03.webp',
    originalSrc:
      '/assets/aistudio/527309698_17919228234109461_1685626698413571070_n_1bf78e48.jpg',
    alt: 'Cake+ Minnie Mouse customized first birthday cake with matching cupcake accent',
    width: 1440,
    height: 1440,
  },
  {
    id: 'cake-04',
    title: 'Ramadan Crescent & Lantern Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-04.webp',
    originalSrc:
      '/assets/aistudio/863977420_122275008818123028_2420159008375263483_n_3e1f03de.jpg',
    alt: 'Cake+ customized Ramadan celebration cake with gold mosque and lantern details',
    width: 1080,
    height: 1440,
  },
  {
    id: 'cake-05',
    title: 'Blush Rosette Doll Birthday Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-05.webp',
    originalSrc:
      '/assets/aistudio/981691628_122282026778123028_256378970562961765_n_61eddf49.jpg',
    alt: 'Cake+ pink rosette princess doll customized 1st birthday cake with butterflies',
    width: 1537,
    height: 2048,
  },
  {
    id: 'cake-06',
    title: 'Pastel Butterfly Two-Tier Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-06.webp',
    originalSrc:
      '/assets/aistudio/981117635_122282026784123028_2938528170413696056_n_674ddbba.jpg',
    alt: 'Cake+ pastel pink and white two-tier butterfly princess birthday cake',
    width: 1537,
    height: 2048,
  },
  {
    id: 'cake-07',
    title: 'Elephant & Cars Two-Tier Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-07.webp',
    originalSrc:
      '/assets/aistudio/981906793_122282026802123028_7519021655183586535_n_865bb432.jpg',
    alt: 'Cake+ two-tier customized first birthday cake with fondant elephant, leaves, and cars',
    width: 1537,
    height: 2048,
  },
  {
    id: 'cake-08',
    title: 'Rich Chocolate Berry Birthday Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/aistudio/cake__1_e2cf8cbd.jpg',
    originalSrc: '/assets/aistudio/cake__1_e2cf8cbd.jpg',
    alt: 'Cake+ glossy dark chocolate ganache birthday cake topped with cherries, cookies, and wafer rolls',
    width: 415,
    height: 739,
  },
  {
    id: 'cake-09',
    title: 'Traditional Peacock Two-Tier Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-09.webp',
    originalSrc: '/assets/aistudio/cake__2_93d0cee6.jpg',
    alt: 'Cake+ traditional two-tier celebration cake featuring sculpted peacock feather and Krishna motif',
    width: 554,
    height: 554,
  },
  {
    id: 'cake-10',
    title: 'Crimson & Gold Pearl Celebration Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-10.webp',
    originalSrc: '/assets/aistudio/cake__3_9cf3277a.jpg',
    alt: 'Cake+ coral red and sunlit yellow smooth cream cake accented with gold spheres',
    width: 335,
    height: 597,
  },
  {
    id: 'cake-11',
    title: 'Sky Balloon Teddy Two-Tier Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-11.webp',
    originalSrc: '/assets/aistudio/cake__4_981970ef.jpg',
    alt: 'Cake+ sky-blue hot air balloon teddy bear customized 2nd birthday cake with clouds',
    width: 554,
    height: 554,
  },
  {
    id: 'cake-12',
    title: 'Family Love Custom Illustration Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-12.webp',
    originalSrc: '/assets/aistudio/image__1__4be6bd5b.jpeg',
    alt: 'Cake+ ivory birthday cake with custom illustrated family topper for husband and dad',
    width: 554,
    height: 554,
  },
  {
    id: 'cake-13',
    title: 'Floral Garden Doll Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-13.webp',
    originalSrc: '/assets/aistudio/image__3__40090147.jpeg',
    alt: 'Cake+ white swirled rosette doll birthday cake decorated with pink blossoms and vines',
    width: 720,
    height: 1280,
  },
  {
    id: 'cake-14',
    title: 'Panda Bamboo Chocolate Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-14.webp',
    originalSrc: '/assets/aistudio/image__4__bd27532e.jpeg',
    alt: 'Cake+ playful panda themed chocolate crumb cake surrounded by wafer roll bamboo fence',
    width: 720,
    height: 1280,
  },
  {
    id: 'cake-15',
    title: 'Royal Pink Tiara First Birthday Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-15.webp',
    originalSrc: '/assets/aistudio/image__5__8fc17095.jpeg',
    alt: 'Cake+ quilted pastel pink fondant first birthday cake crowned with a golden tiara',
    width: 700,
    height: 837,
  },
  {
    id: 'cake-16',
    title: 'Dreamy Clouds & Car Two-Tier Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-16.webp',
    originalSrc:
      '/assets/aistudio/981467127_122282026838123028_8947143054000147166_n_951d018e.jpg',
    alt: 'Cake+ blue and white two-tier customized first birthday cake with clouds, stars, and car',
    width: 1537,
    height: 2048,
  },
  {
    id: 'cake-17',
    title: 'Golden Milestone 50th Photo Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-17.webp',
    originalSrc: '/assets/aistudio/image__2__18dc9956.jpeg',
    alt: 'Cake+ butterscotch customized 50th milestone photo cake with gold finish and piped border',
    width: 1728,
    height: 3874,
  },
  {
    id: 'cake-18',
    title: 'Oreo Chocolate Drip Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-18.webp',
    originalSrc:
      '/assets/aistudio/877397662_122275014122123028_1009661570178979706_n_367af704.jpg',
    alt: 'Cake+ glossy dark chocolate drip cake topped with Oreo cookies, wafer rolls, chocolate truffles, and dark chocolate squares',
    width: 1440,
    height: 1440,
  },
  {
    id: 'cake-19',
    title: 'Butterfly Two-Tier Choco Truffle Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-19.webp',
    originalSrc:
      '/assets/aistudio/469842435_122181293522123028_1494243130211912526_n_1bbe542c.jpg',
    alt: 'Cake+ two-tier choco truffle birthday cake decorated with blush butterfly toppers, wafer rolls, and gold pearls',
    width: 2048,
    height: 2048,
  },
  {
    id: 'cake-20',
    title: 'Lotus Biscoff Caramel Drip Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-20.webp',
    originalSrc:
      '/assets/aistudio/524518644_17918137176109461_9142256865896512701_n_ef9af61a.jpg',
    alt: 'Cake+ Lotus Biscoff caramel drip customized birthday cake with biscuit crumb border and pink heart toppers',
    width: 1440,
    height: 1440,
  },
  {
    id: 'cake-21',
    title: 'Rainbow Racing Cars Birthday Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-21.webp',
    originalSrc:
      '/assets/aistudio/523362817_17917908408109461_7513583693925935565_n_88142db4.jpg',
    alt: 'Cake+ colorful rainbow-striped racing cars themed birthday cake with blue, red, and yellow car toppers and white drip',
    width: 1440,
    height: 1440,
  },
  {
    id: 'cake-22',
    title: 'Jungle Safari Three-Tier Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-22.webp',
    originalSrc:
      '/assets/aistudio/526941198_17918997714109461_1000593314146724014_n_db17a34a.jpg',
    alt: 'Cake+ three-tier mint green jungle safari birthday cake with tiger, monkey, elephant, lion, palm tree, and yellow flowers',
    width: 1440,
    height: 1440,
  },
  {
    id: 'cake-23',
    title: 'Green Butterfly & Rainbow 1st Birthday Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-23.webp',
    originalSrc:
      '/assets/aistudio/524160283_17918009901109461_5251839928200611726_n_4ad98213.jpg',
    alt: 'Cake+ two-tier green butterfly and rainbow customized first birthday cake with green and gold spheres and stars',
    width: 1440,
    height: 1440,
  },
  {
    id: 'cake-24',
    title: 'Fresh Fruit & Chocolate Drip Cake',
    category: 'Customized Cakes',
    thumbnailSrc: '/assets/gallery-thumbs/cake-24.webp',
    originalSrc:
      '/assets/aistudio/470462587_122183337188123028_1861111795615084352_n_8f6d3bcb.jpg',
    alt: 'Cake+ white fresh cream birthday cake with dark chocolate drip, fresh strawberries, kiwi, pomegranate, and chocolate shards',
    width: 1440,
    height: 1800,
  },
];
