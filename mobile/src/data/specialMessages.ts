import type { LibraryMessage, MessageLibraryCategory } from '../types';

export const MESSAGE_LIBRARY_CATEGORIES: {
  category: MessageLibraryCategory;
  expectedCount: number;
  description: string;
}[] = [
  {
    category: 'Romantic Messages',
    expectedCount: 10,
    description: 'Intimate, poetic, and passionate expressions for partners and spouses.',
  },
  {
    category: 'Love and Affection Messages',
    expectedCount: 10,
    description: 'Tender everyday warmth for partners, family members, and cherished friends.',
  },
  {
    category: 'Birthday Messages',
    expectedCount: 20,
    description: 'Sweet, nostalgic, funny, thoughtful, romantic, and professional birthday wishes.',
  },
  {
    category: 'Wedding and Marriage Messages',
    expectedCount: 10,
    description: 'Ceremony toasts and blessings for newlyweds and married couples.',
  },
  {
    category: 'Anniversary Messages',
    expectedCount: 10,
    description: 'Milestone reflections for romantic anniversaries and business partnership years.',
  },
  {
    category: 'Sadness, Comfort and Encouragement Messages',
    expectedCount: 10,
    description: 'Compassionate words for grief, hard seasons, recovery, and quiet strength.',
  },
  {
    category: 'Congratulations Messages',
    expectedCount: 10,
    description: 'Joyful applause for personal breakthroughs, graduations, and proud milestones.',
  },
  {
    category: 'Promotion and Career Achievement Messages',
    expectedCount: 10,
    description: 'Executive and friendly notes honoring promotions, new roles, and business wins.',
  },
  {
    category: 'New Baby and Childbirth Congratulations',
    expectedCount: 8,
    description: 'Heartfelt welcomes for newborn babies and proud growing families.',
  },
  {
    category: 'Housewarming Messages',
    expectedCount: 7,
    description: 'Warm blessings for new homeowners, fresh keys, and new spaces.',
  },
  {
    category: 'Appreciation and Thank-You Messages',
    expectedCount: 10,
    description: 'Personal gratitude notes and customer-oriented patronage thank-yous.',
  },
  {
    category: 'Messages for Special Occasions',
    expectedCount: 5,
    description: 'Versatile celebrations for retirements, reunions, holidays, and major life turns.',
  },
];

export const SPECIAL_MESSAGES_LIBRARY: LibraryMessage[] = [
  // =========================================================================
  // 1. ROMANTIC MESSAGES (10 messages)
  // =========================================================================
  {
    id: 'rom-01',
    title: 'Quiet Sanctuary in You',
    category: 'Romantic Messages',
    audience: 'personal',
    tone: 'Romantic',
    content:
      'No matter how loud the world becomes outside our door, stepping back into your arms feels like coming home. Every ordinary evening with you still makes my heart race the way it did at the very beginning.',
  },
  {
    id: 'rom-02',
    title: 'Stolen Glance Across the Room',
    category: 'Romantic Messages',
    audience: 'personal',
    tone: 'Romantic',
    content:
      'Even in a crowded room, my eyes still look for yours first. Loving you is not just something I feel—it is the quiet rhythm behind every good thing in my life.',
  },
  {
    id: 'rom-03',
    title: 'Morning Coffee & Forever',
    category: 'Romantic Messages',
    audience: 'personal',
    tone: 'Sweet',
    content:
      'I never knew morning sunlight could feel this gentle until I started waking up beside you. Here is to a lifetime of half-asleep smiles, shared mugs, and choosing each other daily.',
  },
  {
    id: 'rom-04',
    title: 'Unwritten Chapters Together',
    category: 'Romantic Messages',
    audience: 'personal',
    tone: 'Romantic',
    content:
      'If I had to live every season over again, I would still search every road until I found my way back to you. Thank you for turning my wildest hopes into a love I get to hold.',
  },
  {
    id: 'rom-05',
    title: 'Midday Love Note',
    category: 'Romantic Messages',
    audience: 'personal',
    tone: 'Affectionate',
    content:
      'Just pausing in the middle of a busy day to remind you that you are still my favorite thought, my softest place to land, and the person I cannot wait to see tonight.',
  },
  {
    id: 'rom-06',
    title: 'Beneath Every Star',
    category: 'Romantic Messages',
    audience: 'personal',
    tone: 'Emotional',
    content:
      'You know every flaw I hide and every dream I barely whisper, yet you hold them all with tenderness. Being loved by you is the rarest privilege of my life.',
  },
  {
    id: 'rom-07',
    title: 'Still Falling Deeper',
    category: 'Romantic Messages',
    audience: 'personal',
    tone: 'Romantic',
    content:
      'People talk about falling in love as if it happens once, yet every laugh we share and every storm we weather makes me fall for you all over again.',
  },
  {
    id: 'rom-08',
    title: 'My Favorite Adventure',
    category: 'Romantic Messages',
    audience: 'personal',
    tone: 'Sweet',
    content:
      'Whether we are driving somewhere new or sitting quietly on the sofa in sweatpants, anywhere next to you is the only destination I ever want.',
  },
  {
    id: 'rom-09',
    title: 'Voice That Calms Everything',
    category: 'Romantic Messages',
    audience: 'personal',
    tone: 'Romantic',
    content:
      'One conversation with you resets my entire week. Thank you for being my partner, my muse, and my favorite sound at the end of every long day.',
  },
  {
    id: 'rom-10',
    title: 'Promise Without End',
    category: 'Romantic Messages',
    audience: 'personal',
    tone: 'Romantic',
    content:
      'I promise to protect your peace, celebrate your victories as loudly as my own, and hold your hand tighter whenever the road grows steep. Always yours.',
  },

  // =========================================================================
  // 2. LOVE AND AFFECTION MESSAGES (10 messages)
  // =========================================================================
  {
    id: 'love-01',
    title: 'Just Thinking of You Warmly',
    category: 'Love and Affection Messages',
    audience: 'personal',
    tone: 'Affectionate',
    content:
      'Sending you a quiet reminder today that you are deeply cherished, fiercely appreciated, and never far from my thoughts. Hope your day treats you as kindly as you treat everyone else.',
  },
  {
    id: 'love-02',
    title: 'Gentle Family Hug',
    category: 'Love and Affection Messages',
    audience: 'personal',
    tone: 'Emotional',
    content:
      'We do not say it nearly often enough, so let me say it plainly today: life feels safer, brighter, and fuller simply because you are in it. I love you dearly.',
  },
  {
    id: 'love-03',
    title: 'Sunshine on Rainy Days',
    category: 'Love and Affection Messages',
    audience: 'personal',
    tone: 'Sweet',
    content:
      'Your kindness has a way of lingering in a room long after you leave. Thank you for bringing such genuine warmth and gentle humor everywhere you go.',
  },
  {
    id: 'love-04',
    title: 'Distance Cannot Dim This',
    category: 'Love and Affection Messages',
    audience: 'personal',
    tone: 'Affectionate',
    content:
      'Even when schedules and miles keep us apart for a stretch, my affection for you never loses a single spark. Sending you the biggest hug until we catch up in person.',
  },
  {
    id: 'love-05',
    title: 'For Someone Who Shows Up',
    category: 'Love and Affection Messages',
    audience: 'personal',
    tone: 'Thoughtful',
    content:
      'In a hurried world, you still take time to listen, check in, and care wholeheartedly. Please know how deeply loved and valued you are by me.',
  },
  {
    id: 'love-06',
    title: 'Little Things Matter Most',
    category: 'Love and Affection Messages',
    audience: 'personal',
    tone: 'Sweet',
    content:
      'From the small check-in texts to the way you remember tiny details others forget, your love shows up in a hundred quiet ways. I notice every single one.',
  },
  {
    id: 'love-07',
    title: 'Heart Full of Gratitude',
    category: 'Love and Affection Messages',
    audience: 'personal',
    tone: 'Warm',
    content:
      'Whenever I count the true blessings of my life, your name sits right near the top. Thank you for loving me with patience, honesty, and open arms.',
  },
  {
    id: 'love-08',
    title: 'You Are My Safe Space',
    category: 'Love and Affection Messages',
    audience: 'personal',
    tone: 'Emotional',
    content:
      'With you, I never have to wear armor or pretend everything is fine. Thank you for giving me a bond built on unconditional warmth and trust.',
  },
  {
    id: 'love-09',
    title: 'Cheering Loudest for You',
    category: 'Love and Affection Messages',
    audience: 'personal',
    tone: 'Friendly',
    content:
      'Whatever you are stepping into this week, remember you have someone completely in your corner rooting for your joy, rest, and success.',
  },
  {
    id: 'love-10',
    title: 'Evening Peace Blessing',
    category: 'Love and Affection Messages',
    audience: 'personal',
    tone: 'Affectionate',
    content:
      'Wishing you a calm evening wrapped in comfort, good music, and the certainty that you are loved far beyond what words fit on a screen.',
  },

  // =========================================================================
  // 3. BIRTHDAY MESSAGES (20 messages)
  // =========================================================================
  {
    id: 'bday-01',
    title: 'Lifelong Friend Gratitude',
    category: 'Birthday Messages',
    audience: 'personal',
    tone: 'Emotional',
    content:
      'Happy birthday! Looking back at every chapter we have walked through together, I am endlessly grateful for your loyalty, your laugh, and the steady light you bring into my life. May this new year bring everything your heart has been waiting for.',
  },
  {
    id: 'bday-02',
    title: 'Sweet Morning Sunshine',
    category: 'Birthday Messages',
    audience: 'personal',
    tone: 'Sweet',
    content:
      'Wishing the brightest, sweetest birthday to someone who makes every ordinary day feel warmer just by being in it. Hope today spoils you with your favorite treats and zero responsibilities.',
  },
  {
    id: 'bday-03',
    title: 'Classic Upbeat Celebration',
    category: 'Birthday Messages',
    audience: 'personal',
    tone: 'Friendly',
    content:
      'Happy birthday! Here is to another trip around the sun filled with good food, great company, and unforgettable stories. Let us celebrate properly very soon!',
  },
  {
    id: 'bday-04',
    title: 'Playful Cake & Naps Rule',
    category: 'Birthday Messages',
    audience: 'personal',
    tone: 'Funny',
    content:
      'Happy birthday! Official reminder that birthday cake calories are legally exempt today, and afternoon naps count as high-level productivity. Enjoy your reign!',
  },
  {
    id: 'bday-05',
    title: 'Reflective Year Ahead',
    category: 'Birthday Messages',
    audience: 'personal',
    tone: 'Thoughtful',
    content:
      'On your birthday, take a quiet moment to honor how far you have come and how many lives you have lifted along the way. Wishing you a year of clarity and deep joy.',
  },
  {
    id: 'bday-06',
    title: 'Soulmate Birthday Devotion',
    category: 'Birthday Messages',
    audience: 'personal',
    tone: 'Romantic',
    content:
      'Happy birthday to my favorite person in the world. Every year beside you feels like my favorite story getting even richer. Tonight and every day ahead, I celebrate you.',
  },
  {
    id: 'bday-07',
    title: 'Executive Client Birthday Note',
    category: 'Birthday Messages',
    audience: 'business',
    tone: 'Professional',
    content:
      'Warmest birthday wishes! It has been an honor working alongside you, and we sincerely appreciate your continued trust and partnership. Wishing you great health and a memorable celebration ahead.',
  },
  {
    id: 'bday-08',
    title: 'Childhood Roots & School Memories',
    category: 'Birthday Messages',
    audience: 'personal',
    tone: 'Emotional',
    content:
      'Happy birthday to someone who knew me before the world got complicated. From our school days to right now, your friendship remains one of the finest constants in my life.',
  },
  {
    id: 'bday-09',
    title: 'Family Affection Blessing',
    category: 'Birthday Messages',
    audience: 'personal',
    tone: 'Sweet',
    content:
      'Happy birthday! Having you in our family is a gift none of us ever take for granted. May this year return every bit of kindness and care you pour into everyone around you.',
  },
  {
    id: 'bday-10',
    title: 'Zero-Adulting Pass',
    category: 'Birthday Messages',
    audience: 'personal',
    tone: 'Funny',
    content:
      'Happy birthday! You are officially excused from checking work emails, folding laundry, and pretending to enjoy plain salad for the next twenty-four hours.',
  },
  {
    id: 'bday-11',
    title: 'Valued Customer Birthday Greeting',
    category: 'Birthday Messages',
    audience: 'business',
    tone: 'Warm',
    content:
      'Happy birthday from all of us! Thank you for being such a wonderful customer and making our work genuinely rewarding. We hope your special day brings happiness and relaxation.',
  },
  {
    id: 'bday-12',
    title: 'Midnight Birthday Love Letter',
    category: 'Birthday Messages',
    audience: 'personal',
    tone: 'Romantic',
    content:
      'Happy birthday, my love. Watching you walk through life with such grace and warmth makes me fall for you deeper every year. May every wish you make tonight come true.',
  },
  {
    id: 'bday-13',
    title: 'Birthday Coffee Invite',
    category: 'Birthday Messages',
    audience: 'personal',
    tone: 'Friendly',
    content:
      'Happy birthday! Wishing you a fantastic day packed with your favorite things. Save an hour for me this week—your celebratory coffee and pastry are on my tab.',
  },
  {
    id: 'bday-14',
    title: 'Restorative Peace Wish',
    category: 'Birthday Messages',
    audience: 'personal',
    tone: 'Thoughtful',
    content:
      'Wishing you a deeply restorative birthday. You spend so much of the year taking care of others; today I hope you let everyone pour right back into you.',
  },
  {
    id: 'bday-15',
    title: 'Business Partner Milestone Respect',
    category: 'Birthday Messages',
    audience: 'business',
    tone: 'Professional',
    content:
      'Wishing you a very happy birthday and a prosperous year ahead. Collaborating with you and your team has been a genuine pleasure, and we wish you every success.',
  },
  {
    id: 'bday-16',
    title: 'VIP Client Appreciation Birthday',
    category: 'Birthday Messages',
    audience: 'business',
    tone: 'Appreciative',
    content:
      'Happy birthday! Clients like you make every project meaningful, and we are truly grateful for your continued support. Wishing you a joyful celebration and a bright year ahead.',
  },
  {
    id: 'bday-17',
    title: 'Mentor & Guide Birthday Salute',
    category: 'Birthday Messages',
    audience: 'both',
    tone: 'Thoughtful',
    content:
      'Happy birthday! Your generosity with your time and wisdom has made a lasting difference in my journey. Wishing you a celebration surrounded by people who appreciate you deeply.',
  },
  {
    id: 'bday-18',
    title: 'Candles & Weather Advisory Humor',
    category: 'Birthday Messages',
    audience: 'personal',
    tone: 'Funny',
    content:
      'Happy birthday! Lighting all those candles might trigger a local breeze advisory, yet somehow you keep looking sharper every single year. Have an unforgettable party!',
  },
  {
    id: 'bday-19',
    title: 'Long-Distance Heartbeat',
    category: 'Birthday Messages',
    audience: 'personal',
    tone: 'Sweet',
    content:
      'Even with miles between us today, I am cheering the loudest for you! Sending a giant birthday hug and a promise to toast together the moment we reunite.',
  },
  {
    id: 'bday-20',
    title: 'Boutique Loyalty Birthday Wish',
    category: 'Birthday Messages',
    audience: 'business',
    tone: 'Warm',
    content:
      'Happy birthday! Thank you for choosing us and being part of our community. We wish you a joyful day and look forward to serving you for many birthdays to come.',
  },

  // =========================================================================
  // 4. WEDDING AND MARRIAGE MESSAGES (10 messages)
  // =========================================================================
  {
    id: 'wed-01',
    title: 'Wedding Day Joy & Toast',
    category: 'Wedding and Marriage Messages',
    audience: 'personal',
    tone: 'Emotional',
    content:
      'Congratulations on your wedding day! Watching the two of you promise forever today is one of the brightest moments we have ever witnessed. May your marriage stay as radiant as this very day.',
  },
  {
    id: 'wed-02',
    title: 'Lifelong Safe Harbor Blessing',
    category: 'Wedding and Marriage Messages',
    audience: 'personal',
    tone: 'Sweet',
    content:
      'May your marriage always be a safe harbor in busy seasons and a source of easy laughter in quiet ones. Wishing you deepening patience, fierce devotion, and shared peace.',
  },
  {
    id: 'wed-03',
    title: 'Lighthearted Dance Floor Note',
    category: 'Wedding and Marriage Messages',
    audience: 'personal',
    tone: 'Friendly',
    content:
      'Happy wedding day! Today launches the greatest adventure of your lives—save us a dance on the floor tonight and have the honeymoon of your dreams!',
  },
  {
    id: 'wed-04',
    title: 'Executive Wedding Congratulations',
    category: 'Wedding and Marriage Messages',
    audience: 'business',
    tone: 'Professional',
    content:
      'Sincere congratulations on your wedding! Wishing you and your partner a joyous celebration today and a lifetime of happiness, good health, and shared harmony.',
  },
  {
    id: 'wed-05',
    title: 'Timeless Vows Wish',
    category: 'Wedding and Marriage Messages',
    audience: 'personal',
    tone: 'Thoughtful',
    content:
      'As you exchange vows today, may every promise feel effortless in sunshine and unshakeable in rain. Wishing you a deeply blessed beginning to married life.',
  },
  {
    id: 'wed-06',
    title: 'Golden Rule of Daily Kindness',
    category: 'Wedding and Marriage Messages',
    audience: 'personal',
    tone: 'Thoughtful',
    content:
      'Wishing you a marriage rich in small daily kindnesses, honest conversations, and the quiet comfort of knowing your best friend is always walking right beside you.',
  },
  {
    id: 'wed-07',
    title: 'Dinner Agreement Humor',
    category: 'Wedding and Marriage Messages',
    audience: 'personal',
    tone: 'Funny',
    content:
      'Congratulations on tying the knot! May you always agree on what to order for dinner—or at least stay charming enough to share the fries without keeping score.',
  },
  {
    id: 'wed-08',
    title: 'Roots & Wings Marriage Blessing',
    category: 'Wedding and Marriage Messages',
    audience: 'personal',
    tone: 'Emotional',
    content:
      'May your marriage give you deep roots when life feels uncertain and bright wings to chase every bold dream side by side. So happy for the love you two share.',
  },
  {
    id: 'wed-09',
    title: 'Client Family Union Greeting',
    category: 'Wedding and Marriage Messages',
    audience: 'business',
    tone: 'Warm',
    content:
      'Warmest congratulations on your marriage! Our entire team sends heartfelt best wishes as you begin this exciting new chapter together.',
  },
  {
    id: 'wed-10',
    title: 'Music & Home Blessing',
    category: 'Wedding and Marriage Messages',
    audience: 'both',
    tone: 'Warm',
    content:
      'Wishing you a marriage anchored in trust, filled with music and open hospitality, and blessed with lasting joy for decades to come.',
  },

  // =========================================================================
  // 5. ANNIVERSARY MESSAGES (10 messages)
  // =========================================================================
  {
    id: 'anniv-01',
    title: 'Partner Anniversary Devotion',
    category: 'Anniversary Messages',
    audience: 'personal',
    tone: 'Romantic',
    content:
      'Happy anniversary, my love! Every year we add together makes our inside jokes funnier, our roots deeper, and my gratitude for you infinitely bigger.',
  },
  {
    id: 'anniv-02',
    title: 'Another Year Better Together',
    category: 'Anniversary Messages',
    audience: 'personal',
    tone: 'Sweet',
    content:
      'Happy anniversary! Looking through our photos from when we started to where we stand today fills my heart with pride. I would choose you in every lifetime.',
  },
  {
    id: 'anniv-03',
    title: 'Couple Milestone Toast',
    category: 'Anniversary Messages',
    audience: 'personal',
    tone: 'Friendly',
    content:
      'Happy anniversary to one of our favorite couples! Your warmth, humor, and teamwork inspire everyone lucky enough to know you both. Cheers to many more years!',
  },
  {
    id: 'anniv-04',
    title: 'Client Partnership Anniversary',
    category: 'Anniversary Messages',
    audience: 'business',
    tone: 'Professional',
    content:
      'Happy anniversary of our partnership! Thank you for another year of rewarding collaboration, mutual trust, and shared milestones. We look forward to building even more together.',
  },
  {
    id: 'anniv-05',
    title: 'Silver / Milestone Couple Honor',
    category: 'Anniversary Messages',
    audience: 'personal',
    tone: 'Emotional',
    content:
      'Congratulations on another year of walking life’s road hand in hand. Your devotion through seasons bright and quiet is a living masterpiece of love.',
  },
  {
    id: 'anniv-06',
    title: 'Company Founding Anniversary Salute',
    category: 'Anniversary Messages',
    audience: 'business',
    tone: 'Congratulatory',
    content:
      'Congratulations on your business anniversary! Reaching this milestone reflects years of integrity, resilience, and exceptional service to your customers.',
  },
  {
    id: 'anniv-07',
    title: 'Still Putting Up With Me Humor',
    category: 'Anniversary Messages',
    audience: 'personal',
    tone: 'Funny',
    content:
      'Happy anniversary! Another full year of loving each other—and somehow still letting me steal bites off your plate. Truly the highest form of romance.',
  },
  {
    id: 'anniv-08',
    title: 'Quiet Evening Anniversary Note',
    category: 'Anniversary Messages',
    audience: 'personal',
    tone: 'Romantic',
    content:
      'Through every busy calendar and sleepy Sunday morning, you remain my favorite partner in everything. Happy anniversary to my whole heart.',
  },
  {
    id: 'anniv-09',
    title: 'Customer Loyalty Anniversary Thanks',
    category: 'Anniversary Messages',
    audience: 'business',
    tone: 'Appreciative',
    content:
      'Thank you for celebrating another year with us as a valued client! Your continued confidence inspires our team to raise the bar every single month.',
  },
  {
    id: 'anniv-10',
    title: 'Work Anniversary Recognition',
    category: 'Anniversary Messages',
    audience: 'business',
    tone: 'Warm',
    content:
      'Happy work anniversary! Your steady dedication, thoughtfulness, and craftsmanship lift everyone around you. Grateful to celebrate this milestone with you.',
  },

  // =========================================================================
  // 6. SADNESS, COMFORT AND ENCOURAGEMENT MESSAGES (10 messages)
  // =========================================================================
  {
    id: 'comf-01',
    title: 'Sitting Quietly Beside You',
    category: 'Sadness, Comfort and Encouragement Messages',
    audience: 'personal',
    tone: 'Supportive',
    content:
      'I know words cannot carry the full weight of what you are feeling right now, so please know I am simply here—ready to listen, help with errands, or sit quietly beside you.',
  },
  {
    id: 'comf-02',
    title: 'Deepest Sympathy in Loss',
    category: 'Sadness, Comfort and Encouragement Messages',
    audience: 'both',
    tone: 'Emotional',
    content:
      'My heart aches for your loss. May gentle memories bring small sparks of warmth on the hardest days, and may you feel surrounded by care every step forward.',
  },
  {
    id: 'comf-03',
    title: 'One Gentle Step at a Time',
    category: 'Sadness, Comfort and Encouragement Messages',
    audience: 'personal',
    tone: 'Encouraging',
    content:
      'You do not have to solve the whole month tonight. Just breathe through today, give yourself grace, and lean on the people who care deeply about you.',
  },
  {
    id: 'comf-04',
    title: 'Strength in a Heavy Season',
    category: 'Sadness, Comfort and Encouragement Messages',
    audience: 'personal',
    tone: 'Supportive',
    content:
      'Thinking of you during this heavy week. Even when the path looks foggy, your resilience has carried you through storms before—and you do not have to walk this one alone.',
  },
  {
    id: 'comf-05',
    title: 'Warm Get-Well & Recovery Note',
    category: 'Sadness, Comfort and Encouragement Messages',
    audience: 'both',
    tone: 'Warm',
    content:
      'Sending gentle wishes for steady rest and smooth recovery. Please put healing first—everything else can happily wait until you feel strong again.',
  },
  {
    id: 'comf-06',
    title: 'Professional Condolence & Care',
    category: 'Sadness, Comfort and Encouragement Messages',
    audience: 'business',
    tone: 'Professional',
    content:
      'Please accept our heartfelt condolences during this difficult time. Take all the space you need with your family—our team is ready to support you whenever you return.',
  },
  {
    id: 'comf-07',
    title: 'Reminder of Your Worth',
    category: 'Sadness, Comfort and Encouragement Messages',
    audience: 'personal',
    tone: 'Encouraging',
    content:
      'A temporary setback never erases your talent, kindness, or everything you have built. Take a breath, dust off slowly, and trust that brighter chapters are ahead.',
  },
  {
    id: 'comf-08',
    title: 'No Need to Reply Check-In',
    category: 'Sadness, Comfort and Encouragement Messages',
    audience: 'personal',
    tone: 'Thoughtful',
    content:
      'Just dropping a warm note on your doorstep with zero pressure to text back. I am thinking of you, praying for peace, and only one call away whenever you want company.',
  },
  {
    id: 'comf-09',
    title: 'Courage Before a Big Challenge',
    category: 'Sadness, Comfort and Encouragement Messages',
    audience: 'personal',
    tone: 'Encouraging',
    content:
      'Even if nerves are loud today, remember how thoroughly you prepared and how steady your heart is. Walk in with quiet confidence—I believe in you completely.',
  },
  {
    id: 'comf-10',
    title: 'Light Will Return',
    category: 'Sadness, Comfort and Encouragement Messages',
    audience: 'personal',
    tone: 'Emotional',
    content:
      'Grief and exhaustion can make winter feel endless, yet spring always remembers how to return. Until joy feels natural again, let our love hold steady ground for you.',
  },

  // =========================================================================
  // 7. CONGRATULATIONS MESSAGES (10 messages)
  // =========================================================================
  {
    id: 'cong-01',
    title: 'Hard-Earned Victory Cheers',
    category: 'Congratulations Messages',
    audience: 'personal',
    tone: 'Congratulatory',
    content:
      'Huge congratulations! Nobody saw all the late nights and quiet persistence behind the scenes the way we did—seeing this win land in your hands is pure joy!',
  },
  {
    id: 'cong-02',
    title: 'Graduation Milestone Pride',
    category: 'Congratulations Messages',
    audience: 'personal',
    tone: 'Emotional',
    content:
      'Congratulations on graduating! Every early morning, exam, and sacrifice led to this proud moment. Step boldly into everything waiting for you next!',
  },
  {
    id: 'cong-03',
    title: 'Business Launch Applause',
    category: 'Congratulations Messages',
    audience: 'business',
    tone: 'Professional',
    content:
      'Congratulations on your exciting launch! Turning a bold vision into reality takes remarkable focus and courage—wishing you strong momentum and loyal customers ahead.',
  },
  {
    id: 'cong-04',
    title: 'Personal Goal Unlocked',
    category: 'Congratulations Messages',
    audience: 'personal',
    tone: 'Friendly',
    content:
      'Way to go! You set your sights high and followed through step by step. Take tonight to celebrate properly—you earned every bit of applause!',
  },
  {
    id: 'cong-05',
    title: 'Client Award & Recognition Note',
    category: 'Congratulations Messages',
    audience: 'business',
    tone: 'Appreciative',
    content:
      'Warmest congratulations on your recent recognition! Seeing your team’s dedication honored publicly is richly deserved, and we are proud to work alongside you.',
  },
  {
    id: 'cong-06',
    title: 'Engagement & Happy News',
    category: 'Congratulations Messages',
    audience: 'personal',
    tone: 'Sweet',
    content:
      'Congratulations on your joyful news! My smile has not left my face since hearing about it—wishing you endless happiness as you celebrate this milestone.',
  },
  {
    id: 'cong-07',
    title: 'Creative Project Completion',
    category: 'Congratulations Messages',
    audience: 'both',
    tone: 'Thoughtful',
    content:
      'Congratulations on crossing the finish line with something truly meaningful! Your craftsmanship and patience shine through every detail.',
  },
  {
    id: 'cong-08',
    title: 'Playful Champion Toast',
    category: 'Congratulations Messages',
    audience: 'personal',
    tone: 'Funny',
    content:
      'Congratulations, superstar! Please remember us regular folks down here while you enjoy the view from the winner’s podium—dinner celebration is mandatory!',
  },
  {
    id: 'cong-09',
    title: 'Expansion & New Branch Salute',
    category: 'Congratulations Messages',
    audience: 'business',
    tone: 'Congratulatory',
    content:
      'Congratulations on expanding your operations! Wishing your entire organization continued growth, smooth execution, and thriving partnerships in this new chapter.',
  },
  {
    id: 'cong-10',
    title: 'Heartfelt Pride Note',
    category: 'Congratulations Messages',
    audience: 'personal',
    tone: 'Warm',
    content:
      'So incredibly proud of you! Watching good things happen to people who work honestly and care deeply makes today worth celebrating twice.',
  },

  // =========================================================================
  // 8. PROMOTION AND CAREER ACHIEVEMENT MESSAGES (10 messages)
  // =========================================================================
  {
    id: 'prom-01',
    title: 'Well-Deserved Promotion Salute',
    category: 'Promotion and Career Achievement Messages',
    audience: 'both',
    tone: 'Congratulatory',
    content:
      'Congratulations on your well-deserved promotion! Your leadership, integrity, and calm problem-solving earned every ounce of this recognition. Excited to watch you shine in the new role!',
  },
  {
    id: 'prom-02',
    title: 'Executive Career Step Forward',
    category: 'Promotion and Career Achievement Messages',
    audience: 'business',
    tone: 'Professional',
    content:
      'Warmest congratulations on stepping into your new leadership position. Your track record of thoughtful execution has always stood out—wishing you great impact ahead.',
  },
  {
    id: 'prom-03',
    title: 'Friend’s Career Breakthrough',
    category: 'Promotion and Career Achievement Messages',
    audience: 'personal',
    tone: 'Friendly',
    content:
      'Big congratulations on the new title! You worked tirelessly for this opportunity, and seeing your talent rewarded feels amazing. Let us celebrate over dinner this week!',
  },
  {
    id: 'prom-04',
    title: 'New Chapter & Fresh Opportunity',
    category: 'Promotion and Career Achievement Messages',
    audience: 'both',
    tone: 'Encouraging',
    content:
      'Congratulations on landing your new role! They are fortunate to gain your creativity, grit, and generosity as a teammate. Wishing you a smooth and inspiring first month.',
  },
  {
    id: 'prom-05',
    title: 'Client Promotion Partnership Note',
    category: 'Promotion and Career Achievement Messages',
    audience: 'business',
    tone: 'Warm',
    content:
      'Congratulations on your promotion! Working with you has been a highlight for our team, and we look forward to supporting your expanded goals in the months ahead.',
  },
  {
    id: 'prom-06',
    title: 'Certification & Licensure Triumph',
    category: 'Promotion and Career Achievement Messages',
    audience: 'both',
    tone: 'Thoughtful',
    content:
      'Congratulations on earning your credential! Mastering this milestone took discipline and real sacrifice—be proud of opening a brand-new door in your career.',
  },
  {
    id: 'prom-07',
    title: 'Corner Office Humor',
    category: 'Promotion and Career Achievement Messages',
    audience: 'personal',
    tone: 'Funny',
    content:
      'Congratulations on the promotion! Enjoy the extra authority, the bigger challenges, and hopefully an expense account generous enough for celebratory pastries.',
  },
  {
    id: 'prom-08',
    title: 'Inspiring Leadership Praise',
    category: 'Promotion and Career Achievement Messages',
    audience: 'business',
    tone: 'Appreciative',
    content:
      'Congratulations on your advancement! Great teams grow around leaders who listen well and elevate others—you embody both every single day.',
  },
  {
    id: 'prom-09',
    title: 'Family Career Pride',
    category: 'Promotion and Career Achievement Messages',
    audience: 'personal',
    tone: 'Emotional',
    content:
      'We could not be prouder of your career achievement! Watching your dedication blossom into real influence and opportunity is one of our favorite sights.',
  },
  {
    id: 'prom-10',
    title: 'Board / Keynote Achievement Note',
    category: 'Promotion and Career Achievement Messages',
    audience: 'business',
    tone: 'Professional',
    content:
      'Congratulations on this distinguished professional milestone. Your expertise and clarity continue to set a high benchmark across the industry.',
  },

  // =========================================================================
  // 9. NEW BABY AND CHILDBIRTH CONGRATULATIONS (8 messages)
  // =========================================================================
  {
    id: 'baby-01',
    title: 'Warm Welcome to Little One',
    category: 'New Baby and Childbirth Congratulations',
    audience: 'personal',
    tone: 'Emotional',
    content:
      'Welcome to the world, little one! Congratulations to the proud new parents on this precious arrival. May your home overflow with tiny giggles, wonder, and gentle naps whenever you catch them.',
  },
  {
    id: 'baby-02',
    title: 'Two Tiny Feet, Endless Joy',
    category: 'New Baby and Childbirth Congratulations',
    audience: 'personal',
    tone: 'Sweet',
    content:
      'Heartfelt congratulations on the birth of your beautiful baby! Your family just grew by two tiny feet and a whole universe of love. Wishing everyone vibrant health and cozy nights.',
  },
  {
    id: 'baby-03',
    title: 'Professional New Baby Note',
    category: 'New Baby and Childbirth Congratulations',
    audience: 'business',
    tone: 'Professional',
    content:
      'Warmest congratulations on the safe arrival of your new baby! Wishing your growing family wonderful health, endless happiness, and precious bonding time together.',
  },
  {
    id: 'baby-04',
    title: 'Coffee & Diaper Humor',
    category: 'New Baby and Childbirth Congratulations',
    audience: 'personal',
    tone: 'Funny',
    content:
      'Congratulations on meeting your tiniest, cutest boss! May your coffee stay hot, your baby sleep longer than expected, and your camera roll fill up happily.',
  },
  {
    id: 'baby-05',
    title: 'Sibling & Family Blessing',
    category: 'New Baby and Childbirth Congratulations',
    audience: 'personal',
    tone: 'Warm',
    content:
      'What a joy welcoming this sweet baby into your loving home! Watching you become parents—and seeing your family grow—brings us so much happiness.',
  },
  {
    id: 'baby-06',
    title: 'Client Family Celebration',
    category: 'New Baby and Childbirth Congratulations',
    audience: 'business',
    tone: 'Warm',
    content:
      'Delighted to hear the wonderful news of your newborn’s arrival! Our entire team sends warmest wishes as you savor these unforgettable first weeks together.',
  },
  {
    id: 'baby-07',
    title: 'Quiet Meal Drop Offer',
    category: 'New Baby and Childbirth Congratulations',
    audience: 'personal',
    tone: 'Thoughtful',
    content:
      'Congratulations on your sweet baby! Whenever you are ready for porch-drop dinners or a quiet helper so you can rest, say the word—we are thrilled for you both.',
  },
  {
    id: 'baby-08',
    title: 'Wonder & Future Blessing',
    category: 'New Baby and Childbirth Congratulations',
    audience: 'personal',
    tone: 'Emotional',
    content:
      'Welcome, sweet miracle! You were wished for, loved before your first breath, and born into hands that will cheer for you forever. Congratulations to the whole family.',
  },

  // =========================================================================
  // 10. HOUSEWARMING MESSAGES (7 messages)
  // =========================================================================
  {
    id: 'house-01',
    title: 'Keys to a New Beginning',
    category: 'Housewarming Messages',
    audience: 'personal',
    tone: 'Sweet',
    content:
      'Congratulations on your beautiful new home! May these four walls hold years of warm dinners, joyful gatherings, quiet Sunday mornings, and lasting peace.',
  },
  {
    id: 'house-02',
    title: 'Homeownership Milestone Cheers',
    category: 'Housewarming Messages',
    audience: 'personal',
    tone: 'Friendly',
    content:
      'Happy new house! You worked so hard to make this dream real—enjoy unpacking, making every room yours, and hosting the first of many unforgettable evenings there.',
  },
  {
    id: 'house-03',
    title: 'Housewarming Prosperity Blessing',
    category: 'Housewarming Messages',
    audience: 'both',
    tone: 'Thoughtful',
    content:
      'Wishing you warmth, abundance, and serenity in your new home. May every doorway welcome true friends, good health, and memories that grow sweeter each year.',
  },
  {
    id: 'house-04',
    title: 'Cardboard Boxes Humor',
    category: 'Housewarming Messages',
    audience: 'personal',
    tone: 'Funny',
    content:
      'Congratulations on the new place! May your Wi-Fi connect on the first try, your sofa fit smoothly around every corner, and those cardboard boxes unpack themselves.',
  },
  {
    id: 'house-05',
    title: 'Client New Home Congratulations',
    category: 'Housewarming Messages',
    audience: 'business',
    tone: 'Professional',
    content:
      'Warmest congratulations on your new home! We are delighted to celebrate this milestone with you and wish you many comfortable, prosperous years in your new space.',
  },
  {
    id: 'house-06',
    title: 'New Commercial Space / Office Toast',
    category: 'Housewarming Messages',
    audience: 'business',
    tone: 'Congratulatory',
    content:
      'Congratulations on moving into your new business space! May this bright new location welcome thriving clients, great ideas, and sustained success.',
  },
  {
    id: 'house-07',
    title: 'Heart & Hearth Blessing',
    category: 'Housewarming Messages',
    audience: 'personal',
    tone: 'Emotional',
    content:
      'A house is built of beams and brick, yet your warmth turns any space into a sanctuary within minutes. Wishing your family endless laughter under this new roof.',
  },

  // =========================================================================
  // 11. APPRECIATION AND THANK-YOU MESSAGES (10 messages)
  // =========================================================================
  {
    id: 'thx-01',
    title: 'First Purchase Patronage Thanks',
    category: 'Appreciation and Thank-You Messages',
    audience: 'business',
    tone: 'Appreciative',
    content:
      'Thank you sincerely for your recent purchase with us! Supporting our business means the world to our team, and we hope everything exceeded your expectations.',
  },
  {
    id: 'thx-02',
    title: 'Loyal Repeat Customer Gratitude',
    category: 'Appreciation and Thank-You Messages',
    audience: 'business',
    tone: 'Warm',
    content:
      'Thank you for choosing us time and time again. Loyal customers like you are the heartbeat of our work, and we never take your continued trust for granted.',
  },
  {
    id: 'thx-03',
    title: 'Referral Appreciation Note',
    category: 'Appreciation and Thank-You Messages',
    audience: 'business',
    tone: 'Professional',
    content:
      'Thank you so much for recommending our services to your network! A referral is the highest compliment a client can give, and we truly value your confidence in us.',
  },
  {
    id: 'thx-04',
    title: 'Friend’s Steadfast Generosity',
    category: 'Appreciation and Thank-You Messages',
    audience: 'personal',
    tone: 'Emotional',
    content:
      'Thank you from the bottom of my heart for stepping in when I needed a steady hand. Your generosity and calm presence made all the difference.',
  },
  {
    id: 'thx-05',
    title: 'Hospitality & Dinner Host Thanks',
    category: 'Appreciation and Thank-You Messages',
    audience: 'personal',
    tone: 'Sweet',
    content:
      'Thank you for such a warm, memorable evening! Everything from the food to the conversation felt effortless—thank you for always opening your home with grace.',
  },
  {
    id: 'thx-06',
    title: 'Quarterly Partnership Check-In',
    category: 'Appreciation and Thank-You Messages',
    audience: 'business',
    tone: 'Professional',
    content:
      'Thank you for your ongoing business and partnership this season. Collaborating with your team has been a genuine pleasure, and we remain committed to serving you well.',
  },
  {
    id: 'thx-07',
    title: 'Thoughtful Gift Thank-You',
    category: 'Appreciation and Thank-You Messages',
    audience: 'personal',
    tone: 'Warm',
    content:
      'Thank you for your wonderfully thoughtful gift! Knowing you paid attention to what I love made it twice as special—I appreciate you more than words say.',
  },
  {
    id: 'thx-08',
    title: 'VIP Patronage Milestone Salute',
    category: 'Appreciation and Thank-You Messages',
    audience: 'business',
    tone: 'Appreciative',
    content:
      'As we mark another season together, we wanted to pause and say thank you for your extraordinary patronage. Clients like you inspire our best work every day.',
  },
  {
    id: 'thx-09',
    title: 'Post-Project Completion Gratitude',
    category: 'Appreciation and Thank-You Messages',
    audience: 'business',
    tone: 'Professional',
    content:
      'Thank you for trusting us with your recent project. We appreciated your clear communication and collaboration—looking forward to our next venture together!',
  },
  {
    id: 'thx-10',
    title: 'Mentor Guidance Thank-You',
    category: 'Appreciation and Thank-You Messages',
    audience: 'both',
    tone: 'Thoughtful',
    content:
      'Thank you for sharing your honest perspective and encouragement when I stood at a crossroads. Your wisdom saved me months of guesswork and gave me real clarity.',
  },

  // =========================================================================
  // 12. MESSAGES FOR SPECIAL OCCASIONS (5 messages)
  // =========================================================================
  {
    id: 'spec-01',
    title: 'Retirement Celebration Salute',
    category: 'Messages for Special Occasions',
    audience: 'both',
    tone: 'Congratulatory',
    content:
      'Congratulations on a remarkable retirement! After years of dedication, mentorship, and impact, may your mornings be unhurried and your adventures entirely your own.',
  },
  {
    id: 'spec-02',
    title: 'Bon Voyage & Safe Travels',
    category: 'Messages for Special Occasions',
    audience: 'personal',
    tone: 'Friendly',
    content:
      'Wishing you smooth flights, unforgettable local flavors, and safe travels on this big journey! Enjoy every moment—and send photos when you land!',
  },
  {
    id: 'spec-03',
    title: 'Season’s Greetings & Year-End Cheer',
    category: 'Messages for Special Occasions',
    audience: 'both',
    tone: 'Warm',
    content:
      'Wishing you peace, good health, and joyful moments with the people who matter most this holiday season—and bright opportunities throughout the coming year.',
  },
  {
    id: 'spec-04',
    title: 'Client Year-End Appreciation Note',
    category: 'Messages for Special Occasions',
    audience: 'business',
    tone: 'Professional',
    content:
      'As this year draws to a close, thank you sincerely for your partnership and goodwill. Wishing you and your team restorative holidays and a prosperous new year.',
  },
  {
    id: 'spec-05',
    title: 'Milestone Reunion Greeting',
    category: 'Messages for Special Occasions',
    audience: 'personal',
    tone: 'Emotional',
    content:
      'Years pass and seasons shift, yet gathering back together makes it feel like yesterday. Grateful for old stories, new laughter, and bonds that never fade.',
  },
];
