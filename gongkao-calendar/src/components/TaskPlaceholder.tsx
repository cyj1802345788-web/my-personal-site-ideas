import type { StudyCategory } from '../types/calendar'

interface TaskPlaceholderProps {
  category: StudyCategory
}

/** 知识点抽取、导航与完成记录接口的视觉占位，第一版不展示虚构内容。 */
export function TaskPlaceholder({ category }: TaskPlaceholderProps) {
  return (
    <section className="placeholder-card" aria-labelledby="placeholder-title">
      <h2 id="placeholder-title">随机知识点区域</h2>
      <p>后续将在这里从对应模块的知识库中随机抽取知识点。</p>
      <div className="future-knowledge-interface" hidden data-category={category}>
        <h3>知识点标题</h3><p>问题内容</p><p>提示</p><p>答案</p>
        <button type="button">上一个</button><button type="button">下一个</button>
        <button type="button">重新随机</button><button type="button">标记完成</button>
      </div>
    </section>
  )
}
