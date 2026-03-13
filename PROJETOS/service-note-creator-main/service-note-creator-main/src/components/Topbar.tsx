interface TopbarProps {
  title: string;
  osCount: number;
  trechoCount: number;
  onSave: () => void;
  onNavigate: (page: string) => void;
}

export default function Topbar({ title, osCount, trechoCount, onSave, onNavigate }: TopbarProps) {
  return (
    <div className="sticky top-0 z-50 border-b border-border px-5 py-2.5 flex items-center justify-between" style={{ background: 'rgba(15,15,15,.95)', backdropFilter: 'blur(10px)' }}>
      <div className="flex items-center gap-2.5">
        <span className="text-[13px] font-bold tracking-[.03em]">{title}</span>
        <span className="badge-green">
          <span className="dot-pulse bg-cd-green" /> Online
        </span>
        <span className="badge-blue">💾 {osCount} OS · {trechoCount} trechos</span>
      </div>
      <div className="flex items-center gap-[7px]">
        <span className="badge-acc">v4.0</span>
        <button className="btn-out-cd" onClick={onSave}>💾 Salvar</button>
        <button className="btn-acc-cd" onClick={() => onNavigate('ns')}>📋 Nova OS</button>
      </div>
    </div>
  );
}
