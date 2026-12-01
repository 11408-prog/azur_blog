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
