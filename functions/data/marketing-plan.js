/**
 * Eight-week content plan written for the six safaris in the catalogue. Everything is added as a
 * draft: a person checks the facts, prices and photos, and a marketing lead approves each item.
 * Captions avoid prices, promises of sightings and customer quotes on purpose.
 */
const { addDays } = require('../lib/dates');

const CAMPAIGNS = {
  safaris: { name: 'Six safaris', objective: 'leads', channels: ['instagram', 'facebook', 'linkedin', 'tiktok', 'youtube', 'whatsapp', 'email', 'website'], weeks: [2, 7], audience: 'Travellers choosing an East African safari in the next 3 to 12 months', goal: 'Bring visitors to each safari page and turn them into booking or quote requests.' },
  planning: { name: 'Plan with confidence', objective: 'awareness', channels: ['instagram', 'facebook', 'linkedin', 'tiktok', 'youtube', 'whatsapp', 'email', 'website'], weeks: [1, 8], audience: 'People planning their first safari, and past customers', goal: 'Answer the questions people ask before they book and grow the newsletter.' },
};

const DAYS = {
  instagram: { day: 0, time: '18:00', format: 'Carousel' },
  linkedin: { day: 0, time: '08:30', format: 'Text post with one photo' },
  facebook: { day: 1, time: '12:00', format: 'Photo post' },
  tiktok: { day: 2, time: '18:30', format: 'Short video, 20 to 40 seconds' },
  website: { day: 2, time: '09:00', format: 'Page or question and answer' },
  email: { day: 3, time: '09:00', format: 'Newsletter' },
  youtube: { day: 3, time: '17:00', format: 'Video, 3 to 6 minutes' },
  whatsapp: { day: 4, time: '10:00', format: 'Status and channel update' },
};

const WEEKS = [
  { theme: 'How booking works', campaign: 'planning', link: '/packages.html', image: 'safari-vehicle', tags: '#SafariPlanning #EastAfrica #WildSafariTours', items: {
    instagram: ['How a safari request works', 'Planning a safari should feel simple. 1. Choose a safari and your dates. 2. Send your request. No payment is taken on the website. 3. We check availability and contact you. 4. Your trip is confirmed only when we tell you so. Start with the link in our profile.', 'Four slides, one step each. Use our own vehicle and landscape photos. Last slide shows the website address.'],
    facebook: ['Which question do you have first?', 'Thinking about a safari but not sure where to begin? Ask us your first question in the comments. Dates, children, comfort, budget: every question is welcome, and a person from our team will answer.', 'One landscape photo without text. Someone must be free to answer comments for two days.'],
    tiktok: ['Three things to decide first', 'Before you book any safari, decide three things: when you can travel, how many days you have, and what you most want to see. Everything else follows from that.', 'A guide speaks to camera beside the vehicle. Add captions on screen. Written consent from everyone shown.'],
    email: ['Your safari, one step at a time', 'Hello,\n\nMany people tell us the hardest part of a safari is knowing where to start. Begin with your dates, your number of days and the one thing you most want to see. Then compare our six safaris and send a request. We check availability before anything is confirmed, and the website takes no payment.\n\nReply to this email if you would like help choosing.', 'Header photo plus one button to the safari list. Include an unsubscribe link and send only to subscribers.'],
    whatsapp: ['Ask us on WhatsApp', 'Planning a safari? Send us your dates and the number of travellers, and we will suggest a route.', 'Vertical photo, 1080 by 1920.'],
  } },
  { theme: 'Kenya Big Five Safari', campaign: 'safaris', link: '/package-detail.html?slug=kenya-big-five', image: 'lion-pride', tags: '#MasaiMara #Kenya #BigFive #Safari', items: {
    instagram: ['Five days in the Masai Mara', 'Lion, leopard, elephant, buffalo and rhino: the Masai Mara is home to all five. Wildlife is wild, so no one can promise what you will see, but five days gives you time to look properly. See the day-by-day plan through the link in our profile.', 'Five slides. Use only photos we own or have permission to use. Name the place on each slide.'],
    facebook: ['Why five days?', 'A short visit to the Mara can feel rushed. Our Kenya Big Five Safari takes five days, with game drives along the Mara River and breakfast in the bush. The full itinerary is on our website.', 'One wide photo of the Mara.'],
    tiktok: ['A morning game drive', 'The day starts before sunrise, when it is cool and the animals are active. This is what a morning drive in the Masai Mara looks like.', 'Clips in time order: dawn, vehicle, plains, breakfast. Natural sound. Keep a legal distance from animals.'],
    email: ['Inside the Kenya Big Five Safari', 'Hello,\n\nThis week we look at our five-day safari in the Masai Mara. You will find the plan for each day on the safari page, together with what you can expect from the drives along the Mara River.\n\nTell us your dates and we will check availability.', 'One photo per day, no more than five. Button to the safari page.'],
    whatsapp: ['Masai Mara, five days', 'Five days in the Masai Mara. Send us your dates and we will check availability.', 'Vertical lion or plains photo.'],
  } },
  { theme: 'Amboseli Elephant Safari', campaign: 'safaris', link: '/package-detail.html?slug=amboseli-elephant', image: 'elephant-kilimanjaro', tags: '#Amboseli #Kilimanjaro #Elephants #Kenya', items: {
    instagram: ['Elephants under Kilimanjaro', 'On a clear morning in Amboseli you can see Mount Kilimanjaro across the border in Tanzania, with elephants crossing the plain in front of it. Clouds often cover the peak later in the day, so we start early.', 'Three to five slides. Lead with the elephant and mountain photo.'],
    facebook: ['The view from Observation Hill', 'Observation Hill gives a wide view across the swamps of Amboseli. It is one of the stops on our four-day Amboseli Elephant Safari.', 'One panorama from the hill. Do not use a stock photo of another place.'],
    tiktok: ['Listen to the elephants', 'No music on this one. Just elephants moving through the swamp in Amboseli.', 'One long steady shot with natural sound. No drone.'],
    email: ['Short on time? Four days in Amboseli', 'Hello,\n\nIf you have less than a week, our four-day Amboseli safari may suit you. It includes game drives, Observation Hill and a nature walk with a Maasai guide.\n\nSee the itinerary, or reply with your questions.', 'Elephant photo and one button.'],
    whatsapp: ['Four days in Amboseli', 'Elephants, wide plains and, on clear mornings, Kilimanjaro. Ask us about four days in Amboseli.', 'Vertical crop of the elephant photo.'],
  } },
  { theme: 'Great Migration Safari', campaign: 'safaris', link: '/package-detail.html?slug=great-migration', image: 'wildebeest-migration', tags: '#GreatMigration #Serengeti #MasaiMara', items: {
    instagram: ['The migration never stops', 'The Great Migration is not one event. The herds move all year through the Serengeti and the Masai Mara, following rain and grass. River crossings are usually seen between about July and October, and no one can set the day.', 'Carousel with a simple map drawn by us, showing where herds usually are by season. Ask a guide to check it.'],
    facebook: ['Crossing or calving?', 'Which would you rather see: the river crossings in the second half of the year, or the young animals in the southern Serengeti early in the year? Tell us in the comments.', 'Two photos side by side.'],
    tiktok: ['What waiting for a crossing is like', 'Sometimes you wait an hour. Sometimes a whole day. Then one wildebeest jumps. A guide explains what they look for.', 'Guide speaks over river footage. Show the waiting, not only the crossing.'],
    email: ['When should you travel for the migration?', 'Hello,\n\nThe best time depends on what you want to see. River crossings are most likely between about July and October. Young animals are born in the southern Serengeti early in the year. Our ten-day safari combines the Serengeti and the Masai Mara.\n\nTell us your dates and we will say honestly what to expect.', 'Seasonal map and one button. A guide checks the dates before sending.'],
    whatsapp: ['Planning for the migration', 'Want to see the Great Migration? Tell us when you can travel and we will tell you where the herds usually are.', 'Vertical herd photo.'],
  } },
  { theme: 'Serengeti Explorer', campaign: 'safaris', link: '/package-detail.html?slug=serengeti-explorer', image: 'sunset-acacia', tags: '#Serengeti #Ngorongoro #Tanzania', items: {
    instagram: ['Seven days in northern Tanzania', 'Open plains in the Serengeti, then down into the Ngorongoro Crater. Our seven-day Serengeti Explorer visits both. Swipe for the route.', 'Seven slides, one per day, matching the itinerary on the website exactly.'],
    facebook: ['A full day in the crater', 'The Ngorongoro Crater has grassland, forest and a lake inside the walls of an old volcano. Our Serengeti Explorer spends a full day there.', 'One photo from the crater rim.'],
    tiktok: ['What is in the safari vehicle?', 'Take a look around the vehicle you will spend your days in, and learn why the roof opens.', 'Walk-around of a real vehicle we use. Hide number plates.'],
    email: ['Serengeti and Ngorongoro in one week', 'Hello,\n\nThe Serengeti Explorer is a seven-day guided safari with the Serengeti plains, a full day in the Ngorongoro Crater and a visit to a Maasai village. A hot air balloon flight can be added.\n\nThe day-by-day plan is on our website.', 'Three photos and one button. Check that the balloon option is available and priced.'],
    whatsapp: ['One week in Tanzania', 'Serengeti and Ngorongoro in seven days. Would you like the itinerary?', 'Vertical sunset photo.'],
  } },
  { theme: 'Zanzibar Beach & Safari Combo', campaign: 'safaris', link: '/package-detail.html?slug=zanzibar-combo', image: 'zanzibar-beach', tags: '#Zanzibar #StoneTown #Tanzania', items: {
    instagram: ['Safari first, beach after', 'Early mornings on safari, then slow days by the sea. Our eight-day combination starts in the Serengeti and ends on Zanzibar.', 'Carousel that moves from plains to ocean.'],
    facebook: ['A walk through Stone Town', 'Carved doors, narrow streets and the smell of spices. Stone Town is a UNESCO World Heritage Site and part of our Zanzibar safari combination.', 'Two or three street photos. Ask before photographing people.'],
    tiktok: ['From plains to ocean', 'One trip, two very different places. From the Serengeti to Zanzibar in eight days.', 'Fast match cuts: dust and sand, dawn and sunset. Use music licensed for business accounts.'],
    email: ['Can one trip have both?', 'Hello,\n\nIf half of your group wants wildlife and the other half wants the beach, this eight-day trip may help. It has game drives in the Serengeti, then Stone Town, a spice farm and the sea.\n\nAsk us which months suit both parts of the trip.', 'Split header photo and one button.'],
    whatsapp: ['Safari and beach', 'Wildlife and white sand in eight days. Ask us about safari and Zanzibar together.', 'Vertical beach photo.'],
  } },
  { theme: 'Gorilla Trekking Rwanda', campaign: 'safaris', link: '/package-detail.html?slug=gorilla-trekking', image: 'gorilla-trekking', tags: '#Rwanda #GorillaTrekking #VolcanoesNationalPark', items: {
    instagram: ['What to know before a gorilla trek', 'You need a permit, good boots and patience. The walk can be short or take several hours, on steep and wet ground. Trekkers must be at least 15 years old, and you should stay home if you are ill, to protect the gorillas.', 'Carousel with one rule per slide. Check each rule with the park authority before posting.'],
    facebook: ['Why permits need time', 'The number of gorilla permits each day is limited, so dates can fill early. If Rwanda is on your list, tell us your dates as soon as you know them.', 'One forest photo. Confirm the current permit rules first.'],
    tiktok: ['Pack for the forest', 'Gloves, long trousers, a rain jacket and boots that already fit well. Here is what goes into a bag for a gorilla trek.', 'Top-down packing video. No brand names.'],
    email: ['Preparing for Rwanda', 'Hello,\n\nA gorilla trek needs more planning than most safaris. Permits are limited, the ground can be steep, and trekkers must be at least 15. Our six-day trip also includes golden monkey tracking and time at Lake Kivu.\n\nReply with your dates and we will explain the permit steps.', 'Gorilla photo and one button. Confirm permit availability before sending.'],
    whatsapp: ['Rwanda permits', 'Thinking about gorilla trekking? Permits are limited. Send us your dates early.', 'Vertical forest photo.'],
  } },
  { theme: 'Pack, prepare and look back', campaign: 'planning', link: '/contact.html', image: 'maasai-culture', tags: '#SafariTips #TravelPrep #WildSafariTours', items: {
    instagram: ['What to pack for a safari', 'Neutral colours, layers for cold mornings, a hat, sunscreen, binoculars and a soft bag. Leave the drone at home, because parks restrict them. Save this post for later.', 'Checklist carousel in our green and gold.'],
    facebook: ['Travelled with us? Tell us how it went', 'If you have travelled with us, we would like to hear about it, good or bad. You can write a review on our website. We read every one.', 'Photo from a real trip with permission. Never write or copy a review ourselves.'],
    tiktok: ['Three mistakes people make', 'Packing too much, planning too many parks, and forgetting a warm layer. Here is what to do instead.', 'A guide speaks to camera, three short cuts.'],
    email: ['Your checklist before you travel', 'Hello,\n\nBefore any safari, check your passport, visa rules, travel insurance and the health advice for your destination with official sources. Then pack light, with a warm layer for the mornings.\n\nReply if you would like us to look at your plans.', 'Plain checklist layout. Link to official government advice, not blogs.'],
    whatsapp: ['Questions before you travel?', 'Travelling soon? Send us your questions about packing, transfers or documents.', 'Vertical photo of a packed bag.'],
  } },
];

/** Who each week speaks to, what we ask them to do, and the slower formats that need more preparation. */
const MORE = [
  { audience: 'People planning their first safari', cta: 'Compare the safaris and send your dates', items: {
    linkedin: ['How we handle a booking request', 'A safari has many moving parts: guides, vehicles, park entry, lodges. That is why a request on our website is not an instant booking. A person checks availability first, and only then do we confirm. It takes a little longer, and it avoids surprises.', 'Photo of the team at work, with consent. No stock office pictures.'],
    youtube: ['Your first safari: how to start planning', 'In this video we answer the first questions people ask: when to travel, how many days to take, and what happens after you send a request on our website.', 'A guide or planner speaks to camera, with chapters: dates, days, request, confirmation. Add captions.'],
    website: ['New question: what happens after I send a request?', 'After you send a request we check availability with our guides and lodges, then contact you. Your trip is confirmed only when we tell you so. No payment is taken on the website.', 'Add as a question under Questions and answers. A manager checks it against the booking terms.'],
  } },
  { audience: 'First-time visitors who want to see the Big Five', cta: 'Read the five-day plan', items: {
    linkedin: ['What a guide does before sunrise', 'Before guests wake up, a guide has checked the vehicle, the weather and the route for the day. Good guiding in the Masai Mara starts long before the first animal is seen.', 'Interview a guide we work with. Publish only with their written consent and approved words.'],
    youtube: ['Five days in the Masai Mara, day by day', 'Follow the plan of our Kenya Big Five Safari from the first game drive to the last breakfast. Wildlife is wild, so every trip is different.', 'One chapter per day, in the same order as the itinerary on the website. Own footage only.'],
    website: ['Check the Kenya Big Five Safari page', 'Five days in the Masai Mara with game drives along the Mara River. Read the plan for each day, see what is included, and send us your dates.', 'Update the summary, photos and included list on the safari page. Check the price with a manager.'],
  } },
  { audience: 'Travellers with less than a week, and photographers', cta: 'See the four-day itinerary', items: {
    linkedin: ['Travelling well in a dry landscape', 'Amboseli depends on swamps fed by water from Kilimanjaro. Staying on the tracks and keeping a distance protects the ground that elephants need. It is the first thing we explain to guests.', 'Landscape photo of Amboseli. Ask a guide to check the facts.'],
    youtube: ['Amboseli in four days', 'Elephants, swamps and, on a clear morning, Kilimanjaro. This video shows what four days in Amboseli look like and when the mountain is usually visible.', 'Open with natural sound. Chapters: arrival, morning drive, Observation Hill, nature walk.'],
    website: ['Check the Amboseli destination page', 'Amboseli is known for its elephants and its view of Kilimanjaro. Mornings are usually the clearest time to see the mountain.', 'Update the best time to visit, the highlights and the main photo.'],
  } },
  { audience: 'Travellers who can choose their dates around the herds', cta: 'Tell us when you can travel', items: {
    linkedin: ['Why we do not promise a river crossing', 'It would be easy to promise guests a river crossing. We do not, because the herds decide. We explain where they usually are in each season and plan enough days to give people a fair chance.', 'One wide herd photo. No crowded vehicle pictures.'],
    youtube: ['The Great Migration, month by month', 'Where are the herds in February, and where in August? A guide explains the yearly route through the Serengeti and the Masai Mara, and what changes from year to year.', 'Simple animated map drawn by us. A guide checks every month before publishing.'],
    website: ['New question: when should I travel for the migration?', 'The herds move all year. River crossings are usually seen between about July and October, and young animals are born in the southern Serengeti early in the year. The exact days change every year.', 'Add as a question and link to the Great Migration Safari.'],
  } },
  { audience: 'Travellers with about a week who want two landscapes', cta: 'Ask for the seven-day itinerary', items: {
    linkedin: ['Two countries, many partners', 'A trip in northern Tanzania depends on local drivers, guides and lodges. If you run a tourism business there and care about safety and fair rates, you can apply to work with us through our website.', 'Link to the partner page. Do not name partners without permission.'],
    youtube: ['Inside the Ngorongoro Crater', 'What does a full day in the Ngorongoro Crater look like? We start on the rim, go down with the morning light and stop by the lake.', 'Own footage. Mention park rules on vehicles and picnic places.'],
    website: ['Check the Serengeti Explorer page', 'Seven days with the Serengeti plains, a full day in the Ngorongoro Crater and a visit to a Maasai village.', 'Check that the balloon flight is listed as an optional extra with a current price.'],
  } },
  { audience: 'Couples and families who want wildlife and rest', cta: 'Ask which months suit both parts', items: {
    linkedin: ['Planning for a group that wants different things', 'Half of the group wants wildlife, the other half wants the sea. We often solve this with order: early mornings on safari first, slow days on Zanzibar after. Rest at the end works better than rest in the middle.', 'One photo of the coast. Keep the text personal and signed by a team member who agreed.'],
    youtube: ['From the Serengeti to Zanzibar', 'Eight days, two very different places. See how the days fit together, from the last game drive to the first walk through Stone Town.', 'Chapters: Serengeti, flight, Stone Town, spice farm, beach. Use music licensed for business accounts.'],
    website: ['Check the Zanzibar destination page', 'Zanzibar combines beaches with Stone Town, a UNESCO World Heritage Site. It works well after a safari in the Serengeti.', 'Update the text, best time to visit and photos.'],
  } },
  { audience: 'Experienced travellers who can walk on steep ground', cta: 'Send your dates early', items: {
    linkedin: ['Small groups, strict rules', 'Gorilla trekking works because access is limited. Permits, small groups and a minimum distance protect the animals, and that is why we ask guests for their dates early.', 'Confirm the current rules with the park authority before publishing.'],
    youtube: ['How to prepare for a gorilla trek', 'Boots, gloves, rain jacket and patience. We go through what to pack, how the day starts and which rules protect the gorillas.', 'Filmed packing guide plus a talk with a guide. No close-up gorilla footage without the right to use it.'],
    website: ['New question: how old must trekkers be?', 'Gorilla trekkers must be at least 15 years old, need a permit, and should stay home if they are ill.', 'Add as a question. Check the rules with the park authority first.'],
  } },
  { audience: 'People about to travel, and past customers', cta: 'Send us your last questions, or write a review', items: {
    linkedin: ['What we learned from eight weeks of questions', 'For eight weeks we answered questions about safaris in public. The most common ones were about timing, children and what to pack. We have added the answers to our website.', 'Rewrite with the questions we really received. Do not publish this text unchanged.'],
    youtube: ['Packing for a safari', 'Neutral colours, warm layers, a soft bag. We pack a real bag on camera and explain why each item is in it, and what to leave at home.', 'Top-down table shot. No brand names.'],
    website: ['Check the questions and answers page', 'Read answers about booking, travel and life on safari. If yours is missing, send us a message.', 'Add the questions customers asked during the last eight weeks.'],
  } },
];
const PLAN = WEEKS.map((week, i) => ({ ...week, audience: MORE[i].audience, cta: MORE[i].cta, items: { ...week.items, ...MORE[i].items } }));

const build = (startDate) => {
  const id = (name) => `plan-${startDate}-${name}`;
  const records = Object.entries(CAMPAIGNS).map(([key, { weeks, name, ...campaign }]) => ['campaigns', id(key), {
    ...campaign, name: `${name} (${startDate})`,
    // The planning campaign has the first and last week, so it runs for the whole eight.
    startDate: addDays(startDate, (weeks[0] - 1) * 7), endDate: addDays(startDate, weeks[1] * 7 - 1),
    ownerUid: null, status: 'planned', budgetUsd: null, targetLeads: null, results: '', utmCampaign: id(key),
  }]);
  PLAN.forEach((week, index) => {
    for (const [channel, [title, caption, creative]] of Object.entries(week.items)) {
      const { day, time, format } = DAYS[channel];
      records.push(['contentItems', id(`w${index + 1}-${channel}`), {
        title, caption, creative, channel, format, campaignId: id(week.campaign), campaignName: `${CAMPAIGNS[week.campaign].name} (${startDate})`,
        scheduledDate: addDays(startDate, index * 7 + day), scheduledTime: time, ownerUid: null,
        theme: week.theme, audience: week.audience, callToAction: week.cta,
        // Text and pictures are due before the approval reminder.
        copyDue: addDays(startDate, index * 7 + day - 7), visualDue: addDays(startDate, index * 7 + day - 5),
        brief: `Week ${index + 1}: ${week.theme}. Goal: ${week.campaign === 'safaris' ? 'send people to the safari page' : 'help people plan and start a conversation'}. Check every fact against the website before review.`,
        hashtags: ['whatsapp', 'email', 'website'].includes(channel) ? '' : week.tags, imageUrl: `/assets/images/${week.image}.jpg`, linkPath: week.link,
        status: 'draft', reviewNote: '', publishedUrl: '', publishedNote: '', metrics: {},
      }]);
    }
  });
  return records;
};

module.exports = { build, WEEKS: PLAN };
