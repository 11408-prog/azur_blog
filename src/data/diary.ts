// 日记数据配置
// 用于管理日记页面的数据

export interface DiaryItem {
	id: number;
	content: string;
	date: string;
	images?: string[];
	location?: string;
	mood?: string;
	tags?: string[];
}

// 日记数据
const diaryData: DiaryItem[] = [
	// 示例
	{
		id: 1,
		content:
			"The falling speed of cherry blossoms is five centimeters per second!",
		date: "2025-01-15T10:30:00Z",
		images: ["/images/diary/sakura.jpg", "/images/diary/1.webp"],
	},
	// 2026-09-25
	{
		id: 2,
		content: "今天是难忘的中秋节，和喜欢的人表白成功QwQ",
		date: "2026-09-25T21:25:00Z",
		images: ["/images/diary/2026-9-25.webp"],
		tags: ["中秋节", "生活", "恋爱"],
		location: "杭州 · 西湖",
	},
	{
		id: 3,
		content: "今天把脚本整理到了 /脚本 目录下",
		date: "2026-11-30T12:54:21Z",
		tags: ["博客"],
		location: "杭州 · 浙江财经大学",
	},
	{
		id: 4,
		content: "新的一个月开始了，一个又一个月，加起来就是一辈子",
		date: "2026-12-01T04:44:08Z",
		tags: ["生活"],
		location: "杭州",
	},
	{
		id: 5,
		content: "虽然担心是正常的，但是一定要考虑对方的感受。\n说不定是磨合期中小小的考验。她是很好的人，很喜欢我，我也喜欢她。",
		date: "2026-12-03T05:23:37Z",
		tags: ["恋爱", "生活"],
		location: "杭州",
	},
	{
		id: 6,
		content: "不知不觉一年就要过完了",
		date: "2026-12-07T10:19:17Z",
		tags: ["生活"],
		location: "杭州",
	},
	{
		id: 7,
		content: "有事要多交流，不能一直憋在心里。否则自己和喜欢的人都会难受的",
		date: "2026-12-10T05:23:55Z",
		tags: ["恋爱", "生活"],
	},
	{
		id: 8,
		content: "Every coin has two sides.",
		date: "2026-12-11T13:42:55Z",
		tags: ["生活", "英语"],
	},
	{
		id: 9,
		content: "当产生误会时一定要耐心解释，万万不可冲动",
		date: "2026-12-16T13:29:02Z",
		tags: ["生活", "恋爱"],
		location: "杭州",
	},
	{
		id: 10,
		content: "不能因为无关紧要的人说的话内耗，那样很不划算",
		date: "2026-12-18T01:56:05Z",
		tags: ["生活"],
	},
	{
		id: 11,
		content: "知足常乐",
		date: "2026-12-19T13:14:51Z",
		tags: ["生活", "恋爱"],
	},
	{
		id: 12,
		content: "累了就休息一下，避免产生误会",
		date: "2026-12-20T08:45:52Z",
		tags: ["生活", "恋爱"],
	},
	{
		id: 13,
		content: "不能总是患得患失，这对于自己和对方都不好",
		date: "2026-12-21T11:12:00Z",
		tags: ["生活", "恋爱"],
	},
	{
		id: 14,
		content: "过度的担忧不仅对自己不好，也是对对方的不信任",
		date: "2026-12-21T23:51:33Z",
		tags: ["生活", "恋爱"],
	},
	{
		id: 15,
		content: "要珍惜对自己宽容和有耐心的人",
		date: "2026-12-22T13:39:13Z",
		images: [
			"/images/diary/1.jpg",
			"/images/diary/2.jpg",
			"/images/diary/3.jpg",
			"/images/diary/4.jpg",
			"/images/diary/5.jpg",
			"/images/diary/6.jpg",
		],
		tags: ["生活", "恋爱"],
	},
	{
		id: 16,
		content: "要多一些信任，少一些焦虑",
		date: "2026-12-24T08:07:04Z",
		tags: ["生活", "恋爱"],
	},
	{
		id: 17,
		content: "尽量不要让你喜欢的人和喜欢你的人伤心，要不然会很后悔",
		date: "2026-12-27T10:51:32Z",
		tags: ["生活", "恋爱"],
	},
	{
		id: 18,
		content: "不能让喜欢的人因为自己哭，除非是因为表白",
		date: "2026-12-27T10:53:51Z",
		tags: ["生活", "恋爱"],
	},
	{
		id: 19,
		content: "三思而后行",
		date: "2026-12-27T10:55:43Z",
		tags: ["生活"],
	},
	{
		id: 20,
		content: "希望对方接纳有缺点的自己，那就要做到接纳有缺点的对方",
		date: "2026-12-28T10:55:31Z",
		tags: ["生活", "恋爱"],
	},
	{
		id: 21,
		content: "有时候感觉自己还挺厉害的",
		date: "2026-12-28T11:00:15Z",
		tags: ["生活", "学习"],
	},
	{
		id: 22,
		content: "不能一边期望她是小孩子，一边期望她是大人",
		date: "2026-12-30T12:31:25Z",
		tags: ["生活", "恋爱"],
	},
	{
		id: 23,
		content: "新的一年，要加油",
		date: "2027-01-02T05:09:13Z",
		tags: ["生活"],
	},
	{
		id: 24,
		content: "有这么好的女孩子当女朋友，感觉很幸福啊",
		date: "2027-01-02T05:11:54Z",
		images: ["/images/diary/6f0ed2438506987e3e03c8df02764255.jpg", "/images/diary/3889c4fe686822d45e870b0099b87d40.jpg"],
		tags: ["生活", "恋爱"],
		mood: "开心",
	},
	{
		id: 25,
		content: "希望包裹完好无损",
		date: "2027-01-02T06:43:08Z",
		tags: ["生活"],
	},
];

// 获取日记列表（按时间倒序）
export const getDiaryList = (limit?: number) => {
	const sortedData = [...diaryData].sort(
		(a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
	);

	if (limit && limit > 0) {
		return sortedData.slice(0, limit);
	}

	return sortedData;
};

// 获取所有标签
export const getAllTags = () => {
	const tags = new Set<string>();
	for (const item of diaryData) {
		if (item.tags) {
			for (const tag of item.tags) {
				tags.add(tag);
			}
		}
	}
	return Array.from(tags).sort();
};
