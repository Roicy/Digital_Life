import React, { useState, useEffect } from 'react';

interface DashboardProps {
  socket: any;
  currentName: string;
  currentPersona: string;
  onClose: () => void;
}

interface Memory {
  id: number;
  content: string;
}

export const Dashboard: React.FC<DashboardProps> = ({ socket, currentName, currentPersona, onClose }) => {
  const [activeTab, setActiveTab] = useState<'profile' | 'memory'>('profile');
  
  // Profile State
  const [name, setName] = useState(currentName);
  const [persona, setPersona] = useState(currentPersona);

  // Memory State
  const [memories, setMemories] = useState<Memory[]>([]);
  const [newMemory, setNewMemory] = useState('');

  // 初始化加载记忆
  useEffect(() => {
    socket.emit('get_memories');
    
    socket.on('memories_data', (data: Memory[]) => {
      setMemories(data);
    });

    socket.on('profile_updated', () => {
      alert('✅ 资料已更新，TA的性格已经改变！');
    });

    return () => {
      socket.off('memories_data');
      socket.off('profile_updated');
    };
  }, [socket]);

  const handleSaveProfile = () => {
    socket.emit('update_profile', { ai_name: name, ai_persona: persona });
  };

  const handleAddMemory = () => {
    if (!newMemory.trim()) return;
    socket.emit('add_memory', { content: newMemory });
    setNewMemory('');
  };

  const handleDeleteMemory = (id: number) => {
    socket.emit('delete_memory', { id });
  };

  return (
    <div style={{
      position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
      background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(10px)',
      zIndex: 200, display: 'flex', justifyContent: 'center', alignItems: 'center'
    }}>
      <div style={{
        width: '600px', height: '500px', background: 'rgba(255,255,255,0.95)',
        borderRadius: '24px', padding: '30px', display: 'flex', flexDirection: 'column',
        boxShadow: '0 20px 60px rgba(0,0,0,0.4)', position: 'relative'
      }}>
        {/* 关闭按钮 */}
        <button onClick={onClose} style={{
          position: 'absolute', top: '20px', right: '20px', background: 'none',
          border: 'none', fontSize: '24px', cursor: 'pointer', color: '#666'
        }}>×</button>

        <h2 style={{ marginTop: 0, marginBottom: '20px', color: '#333' }}>🔧 伴侣控制台</h2>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: '20px', marginBottom: '20px', borderBottom: '1px solid #eee' }}>
          <button 
            onClick={() => setActiveTab('profile')}
            style={{ 
              padding: '10px', background: 'none', border: 'none', cursor: 'pointer',
              fontSize: '16px', fontWeight: 'bold', 
              color: activeTab === 'profile' ? '#007AFF' : '#999',
              borderBottom: activeTab === 'profile' ? '2px solid #007AFF' : 'none'
            }}
          >
            👤 基础设定
          </button>
          <button 
            onClick={() => setActiveTab('memory')}
            style={{ 
              padding: '10px', background: 'none', border: 'none', cursor: 'pointer',
              fontSize: '16px', fontWeight: 'bold', 
              color: activeTab === 'memory' ? '#007AFF' : '#999',
              borderBottom: activeTab === 'memory' ? '2px solid #007AFF' : 'none'
            }}
          >
            🧠 记忆植入
          </button>
        </div>

        {/* 内容区 */}
        <div style={{ flex: 1, overflowY: 'auto' }}>
          
          {/* --- 档案设置 --- */}
          {activeTab === 'profile' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '5px', color: '#666', fontSize: '14px' }}>AI 昵称</label>
                <input 
                  value={name} onChange={e => setName(e.target.value)}
                  style={inputStyle} 
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '5px', color: '#666', fontSize: '14px' }}>性格设定 (System Prompt)</label>
                <textarea 
                  value={persona} onChange={e => setPersona(e.target.value)}
                  style={{ ...inputStyle, height: '150px', resize: 'none' }} 
                  placeholder="例如：你是一个傲娇的猫娘..."
                />
              </div>
              <button onClick={handleSaveProfile} style={btnStyle}>保存修改</button>
            </div>
          )}

          {/* --- 记忆管理 --- */}
          {activeTab === 'memory' && (
            <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
              <div style={{ display: 'flex', gap: '10px', marginBottom: '15px' }}>
                <input 
                  value={newMemory} onChange={e => setNewMemory(e.target.value)}
                  placeholder="输入一段你希望TA记住的事..."
                  style={{ ...inputStyle, flex: 1 }}
                />
                <button onClick={handleAddMemory} style={{ ...btnStyle, width: 'auto' }}>添加</button>
              </div>

              <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {memories.length === 0 && <div style={{ color: '#999', textAlign: 'center', marginTop: '50px' }}>暂无记忆，快去添加吧~</div>}
                
                {memories.map(m => (
                  <div key={m.id} style={{
                    background: '#f5f5f7', padding: '10px', borderRadius: '8px',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '14px'
                  }}>
                    <span>{m.content}</span>
                    <button 
                      onClick={() => handleDeleteMemory(m.id)}
                      style={{ color: '#ff3b30', background: 'none', border: 'none', cursor: 'pointer' }}
                    >删除</button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const inputStyle = {
  width: '100%', padding: '12px', borderRadius: '10px',
  border: '1px solid #ddd', outline: 'none', background: '#f9f9f9', fontSize: '14px', boxSizing: 'border-box' as const
};

const btnStyle = {
  width: '100%', padding: '12px', borderRadius: '10px', border: 'none',
  background: '#007AFF', color: 'white', fontWeight: 'bold', cursor: 'pointer', marginTop: '10px'
};