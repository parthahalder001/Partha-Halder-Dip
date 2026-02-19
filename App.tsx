
import React, { useState, useEffect, useRef } from 'react';
import { 
  Send, 
  Plus, 
  Menu, 
  X, 
  Trash2, 
  MessageSquare, 
  Image as ImageIcon, 
  Mic, 
  User,
  Bot,
  Settings,
  MoreVertical,
  ChevronRight,
  Sparkles,
  Paperclip,
  Wand2,
  Download
} from 'lucide-react';
import { Message, ChatSession } from './types';
import { sendMessageStream, generateImage } from './services/geminiService';
import { Button } from './components/Button';

const App: React.FC = () => {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isTyping, setIsTyping] = useState(false);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [generationMode, setGenerationMode] = useState<'chat' | 'image'>('chat');
  const [previewImage, setPreviewImage] = useState<{data: string, mimeType: string} | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem('gemini_chat_sessions');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setSessions(parsed);
        if (parsed.length > 0) setCurrentSessionId(parsed[0].id);
      } catch (e) { console.error(e); }
    } else {
      createNewChat();
    }
  }, []);

  useEffect(() => {
    if (sessions.length > 0) localStorage.setItem('gemini_chat_sessions', JSON.stringify(sessions));
  }, [sessions]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [sessions, isTyping, isGeneratingImage]);

  const createNewChat = () => {
    const newSession: ChatSession = {
      id: Date.now().toString(),
      title: 'New Chat',
      messages: [],
      updatedAt: Date.now()
    };
    setSessions(prev => [newSession, ...prev]);
    setCurrentSessionId(newSession.id);
    if (window.innerWidth < 1024) setIsSidebarOpen(false);
  };

  const deleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSessions(prev => {
      const filtered = prev.filter(s => s.id !== id);
      if (currentSessionId === id) setCurrentSessionId(filtered.length > 0 ? filtered[0].id : null);
      return filtered;
    });
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = (reader.result as string).split(',')[1];
        setPreviewImage({ data: base64, mimeType: file.type });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!input.trim() && !previewImage) return;
    if (!currentSessionId) return;

    const currentSession = sessions.find(s => s.id === currentSessionId);
    if (!currentSession) return;

    const promptText = input;
    const sentImage = previewImage;
    
    // Add User Message
    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      parts: [
        ...(sentImage ? [{ inlineData: sentImage }] : []),
        { text: promptText }
      ],
      timestamp: Date.now()
    };

    let updatedTitle = currentSession.title;
    if (currentSession.messages.length === 0) updatedTitle = promptText.slice(0, 30) || "Image Analysis";

    setSessions(prev => prev.map(s => 
      s.id === currentSessionId 
        ? { ...s, title: updatedTitle, messages: [...s.messages, userMessage], updatedAt: Date.now() }
        : s
    ));

    setInput('');
    setPreviewImage(null);

    const botMessageId = (Date.now() + 1).toString();

    if (generationMode === 'image') {
      setIsGeneratingImage(true);
      setGenerationMode('chat'); // Reset mode after firing
      try {
        const generated = await generateImage(promptText);
        const botMessage: Message = {
          id: botMessageId,
          role: 'model',
          parts: [
            { inlineData: { data: generated.data, mimeType: generated.mimeType } },
            { text: generated.text || "Here is the image I generated for you." }
          ],
          timestamp: Date.now()
        };
        setSessions(prev => prev.map(s => s.id === currentSessionId ? { ...s, messages: [...s.messages, botMessage] } : s));
      } catch (err) {
        console.error(err);
      } finally {
        setIsGeneratingImage(false);
      }
    } else {
      setIsTyping(true);
      const initialBotMessage: Message = {
        id: botMessageId,
        role: 'model',
        parts: [{ text: '' }],
        timestamp: Date.now()
      };
      setSessions(prev => prev.map(s => s.id === currentSessionId ? { ...s, messages: [...s.messages, initialBotMessage] } : s));

      try {
        let fullResponse = "";
        const stream = sendMessageStream(currentSession.messages, promptText, sentImage || undefined);
        for await (const chunk of stream) {
          fullResponse += chunk;
          setSessions(prev => prev.map(s => 
            s.id === currentSessionId 
              ? {
                  ...s,
                  messages: s.messages.map(m => m.id === botMessageId ? { ...m, parts: [{ text: fullResponse }] } : m)
                }
              : s
          ));
        }
      } catch (error) {
        console.error(error);
      } finally {
        setIsTyping(false);
      }
    }
  };

  const currentSession = sessions.find(s => s.id === currentSessionId);

  return (
    <div className="flex h-screen text-slate-100 overflow-hidden relative">
      {/* Sidebar - Enhanced Glass */}
      <aside className={`
        fixed inset-y-0 left-0 z-50 w-72 glass-panel transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] lg:relative lg:translate-x-0
        ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}
        m-4 rounded-[32px] overflow-hidden ios-shadow
      `}>
        <div className="flex flex-col h-full bg-white/[0.02]">
          <div className="p-6">
            <Button 
              variant="secondary" 
              className="w-full flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 border border-white/10 rounded-2xl h-12 transition-all shadow-lg"
              onClick={createNewChat}
            >
              <Plus size={18} />
              New Chat
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar px-3 space-y-1">
            {sessions.map(s => (
              <div 
                key={s.id}
                onClick={() => {
                  setCurrentSessionId(s.id);
                  if (window.innerWidth < 1024) setIsSidebarOpen(false);
                }}
                className={`
                  group flex items-center gap-3 p-4 rounded-2xl cursor-pointer transition-all duration-300
                  ${currentSessionId === s.id ? 'bg-white/15 border border-white/20 ios-shadow scale-[1.02]' : 'hover:bg-white/5 text-slate-400'}
                `}
              >
                <div className={`p-2 rounded-xl ${currentSessionId === s.id ? 'bg-blue-500/30 text-blue-300' : 'bg-white/5'}`}>
                  <MessageSquare size={16} />
                </div>
                <span className="flex-1 truncate text-sm font-medium">{s.title}</span>
                <button 
                  onClick={(e) => deleteSession(s.id, e)}
                  className="opacity-0 group-hover:opacity-100 p-2 hover:bg-red-500/20 hover:text-red-400 rounded-lg transition-all"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>

          <div className="p-6 border-t border-white/10">
            <div className="flex items-center gap-3 p-3 rounded-2xl hover:bg-white/10 cursor-pointer group transition-all">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center font-bold text-sm shadow-xl group-hover:scale-105 transition-transform">U</div>
              <div className="flex-1 truncate">
                <p className="text-sm font-semibold">User Profile</p>
                <p className="text-[10px] text-blue-400/60 uppercase tracking-widest font-bold">Univerce Pro</p>
              </div>
              <Settings size={18} className="text-white/30 group-hover:rotate-90 transition-transform" />
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col relative min-w-0 p-4">
        {/* Header - Crystal Clear Glass */}
        <header className="h-16 flex items-center justify-between px-6 rounded-[24px] glass-panel mb-4 ios-shadow">
          <div className="flex items-center gap-4">
            <Button 
              variant="ghost" 
              size="icon" 
              className="lg:hidden text-white/70" 
              onClick={() => setIsSidebarOpen(true)}
            >
              <Menu size={22} />
            </Button>
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-500/40">
                <Sparkles size={20} className="text-white" />
              </div>
              <div>
                <h1 className="font-bold text-base tracking-tight leading-none text-white/90">Univerce</h1>
                <p className="text-[10px] text-blue-400/80 font-bold uppercase tracking-tighter">Powered by Flash 3</p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className={`hidden sm:flex px-4 py-1.5 rounded-full border text-[11px] font-bold uppercase tracking-widest transition-all duration-500 ${generationMode === 'image' ? 'bg-purple-500/30 border-purple-400/40 text-purple-300 shadow-[0_0_15px_rgba(168,85,247,0.3)]' : 'bg-white/5 border-white/10 text-white/40'}`}>
              {generationMode === 'image' ? 'Creation' : 'Chat'}
            </div>
            <Button variant="ghost" size="icon" className="text-white/50 hover:text-white transition-colors"><MoreVertical size={20} /></Button>
          </div>
        </header>

        {/* Chat Messages */}
        <div 
          ref={scrollRef}
          className="flex-1 overflow-y-auto custom-scrollbar px-2 space-y-6 max-w-4xl mx-auto w-full pb-36"
        >
          {(!currentSession || currentSession.messages.length === 0) ? (
            <div className="flex flex-col items-center justify-center h-full text-center space-y-8 animate-in fade-in zoom-in duration-700">
              <div className="relative">
                <div className="absolute inset-0 bg-blue-500 blur-[80px] opacity-25 rounded-full animate-pulse"></div>
                <div className="w-24 h-24 rounded-[32px] bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center shadow-2xl relative z-10 border border-white/20">
                  <Sparkles size={48} className="text-white" />
                </div>
              </div>
              <div className="space-y-3">
                <h2 className="text-4xl font-black tracking-tight bg-clip-text text-transparent bg-gradient-to-b from-white to-white/40">Univerce AI</h2>
                <p className="text-white/50 max-w-sm mx-auto text-sm leading-relaxed font-medium">
                  The ultimate glass interface for the most advanced intelligence.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-xl">
                <WelcomePrompt onClick={() => { setGenerationMode('image'); setInput("A glass sculpture of a nebula inside a diamond box."); }} label="Generate Masterpiece" />
                <WelcomePrompt onClick={() => setInput("Teach me something mind-blowing about space.")} label="Space Facts" />
                <WelcomePrompt onClick={() => setInput("Write a sleek landing page code in React.")} label="Development" />
                <WelcomePrompt onClick={() => setInput("How to make a perfect Espresso?")} label="Lifestyle" />
              </div>
            </div>
          ) : (
            currentSession.messages.map((msg) => (
              <div 
                key={msg.id} 
                className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'} animate-in fade-in slide-in-from-bottom-4 duration-500`}
              >
                {msg.role === 'model' && (
                  <div className="w-9 h-9 rounded-[14px] glass-panel flex items-center justify-center mt-1 flex-shrink-0 ios-shadow border-white/10">
                    <Bot size={20} className="text-blue-400" />
                  </div>
                )}
                
                <div className={`max-w-[85%] space-y-2`}>
                  {msg.parts.map((part, idx) => (
                    <div key={idx} className="group relative">
                      {part.inlineData && (
                        <div className="relative mb-3 max-w-lg rounded-[28px] overflow-hidden border border-white/20 shadow-2xl transition-all hover:scale-[1.02] bg-white/5 backdrop-blur-md">
                          <img 
                            src={`data:${part.inlineData.mimeType};base64,${part.inlineData.data}`} 
                            alt="Generated" 
                            className="w-full h-auto object-cover max-h-[500px]"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"></div>
                          <button 
                            className="absolute bottom-4 right-4 p-3 bg-white/10 backdrop-blur-xl rounded-full text-white border border-white/20 opacity-0 group-hover:opacity-100 transition-all hover:bg-white/20 hover:scale-110"
                            onClick={() => {
                              const link = document.createElement('a');
                              link.href = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
                              link.download = `univerce-${Date.now()}.png`;
                              link.click();
                            }}
                          >
                            <Download size={20} />
                          </button>
                        </div>
                      )}
                      {part.text && (
                        <div className={`
                          p-4 rounded-[24px] leading-relaxed text-[15px] shadow-lg
                          ${msg.role === 'user' 
                            ? 'glass-user-bubble text-white rounded-tr-sm' 
                            : 'glass-bot-bubble text-white rounded-tl-sm'}
                        `}>
                          <p className="whitespace-pre-wrap">{part.text}</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {msg.role === 'user' && (
                  <div className="w-9 h-9 rounded-[14px] bg-blue-600 flex items-center justify-center mt-1 flex-shrink-0 shadow-lg shadow-blue-500/40 border border-white/20">
                    <User size={18} className="text-white" />
                  </div>
                )}
              </div>
            ))
          )}
          {(isTyping || isGeneratingImage) && (
            <div className="flex gap-3 items-start animate-in fade-in duration-300">
              <div className="w-9 h-9 rounded-[14px] glass-panel flex items-center justify-center flex-shrink-0">
                <Bot size={20} className="text-blue-400" />
              </div>
              <div className="glass-bot-bubble px-5 py-4 rounded-[24px] rounded-tl-sm">
                <div className="flex items-center gap-3">
                  <div className="flex gap-1.5 items-center">
                    <div className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                    <div className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                    <div className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce"></div>
                  </div>
                  {isGeneratingImage && <span className="text-[10px] font-black uppercase tracking-widest text-blue-400/80 animate-pulse">Creating Reality...</span>}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Input Area - Pure Crystal Floating Capsule */}
        <div className="absolute bottom-8 left-0 right-0 px-6">
          <div className="max-w-4xl mx-auto relative">
            {/* Image Preview */}
            {previewImage && (
              <div className="absolute bottom-full mb-4 left-0 animate-in zoom-in slide-in-from-bottom-2 duration-300">
                <div className="glass-panel p-2 rounded-[28px] ios-shadow">
                  <img 
                    src={`data:${previewImage.mimeType};base64,${previewImage.data}`} 
                    alt="Preview" 
                    className="w-24 h-24 object-cover rounded-[20px] border border-white/20 shadow-xl"
                  />
                  <button 
                    onClick={() => setPreviewImage(null)}
                    className="absolute -top-2 -right-2 bg-white/10 backdrop-blur-2xl rounded-full p-2 text-white hover:bg-red-500 transition-all border border-white/20 shadow-lg"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            )}

            <form 
              onSubmit={handleSendMessage}
              className={`input-glass p-2 rounded-[36px] ios-shadow transition-all duration-700 flex items-end gap-2 ${generationMode === 'image' ? 'ring-2 ring-purple-500/50 shadow-purple-500/20' : 'focus-within:ring-2 focus-within:ring-blue-500/40 shadow-blue-500/10'}`}
            >
              <div className="flex items-center gap-1 p-1">
                <input type="file" className="hidden" ref={fileInputRef} onChange={handleImageUpload} accept="image/*" />
                <Button 
                  type="button" variant="ghost" size="icon" 
                  className="text-white/30 hover:text-blue-400 rounded-full h-11 w-11 transition-all hover:bg-white/5"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Paperclip size={20} />
                </Button>
                <Button 
                  type="button" variant="ghost" size="icon" 
                  className={`rounded-full h-11 w-11 transition-all ${generationMode === 'image' ? 'text-purple-300 bg-purple-500/30 border border-purple-400/20' : 'text-white/30 hover:text-purple-400 hover:bg-white/5'}`}
                  onClick={() => setGenerationMode(prev => prev === 'chat' ? 'image' : 'chat')}
                >
                  <Wand2 size={20} />
                </Button>
              </div>

              <textarea 
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                placeholder={generationMode === 'image' ? "Describe your vision..." : "Chat with Univerce..."}
                className="flex-1 bg-transparent border-none focus:ring-0 text-white placeholder-white/20 resize-none max-h-48 py-4 px-2 text-[15px] font-medium custom-scrollbar"
                style={{ height: 'auto' }}
                onInput={(e) => {
                  const target = e.target as HTMLTextAreaElement;
                  target.style.height = 'auto';
                  target.style.height = `${target.scrollHeight}px`;
                }}
              />

              <Button 
                type="submit" 
                variant="primary" 
                size="icon" 
                disabled={(!input.trim() && !previewImage) || isTyping || isGeneratingImage}
                className={`
                  mb-1 mr-1 rounded-full h-11 w-11 transition-all duration-500 shadow-xl
                  ${generationMode === 'image' ? 'bg-purple-600 shadow-purple-500/50' : 'bg-blue-600 shadow-blue-500/50'}
                  ${(!input.trim() && !previewImage) ? 'opacity-10 scale-90' : 'scale-100 hover:scale-110 active:scale-95'}
                `}
              >
                <Send size={18} />
              </Button>
            </form>
            <p className="text-center text-[9px] text-white/10 mt-4 font-black uppercase tracking-[0.2em]">
              POWERED BY UNIVERCE
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};

const WelcomePrompt = ({ label, onClick }: { label: string, onClick: () => void }) => (
  <button 
    onClick={onClick}
    className="flex items-center justify-between p-5 rounded-[24px] glass-panel hover:bg-white/10 transition-all duration-500 text-left group border-white/5 shadow-lg active:scale-95"
  >
    <span className="text-white/70 font-semibold text-sm group-hover:text-white transition-colors">{label}</span>
    <div className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center group-hover:bg-blue-500/40 group-hover:text-white transition-all border border-white/10">
      <ChevronRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
    </div>
  </button>
);

export default App;
