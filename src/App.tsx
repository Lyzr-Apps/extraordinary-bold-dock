import { useState, useRef, useEffect } from 'react'
import { Send, X, MessageCircle, Loader2, AlertCircle, CheckCircle2, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card } from '@/components/ui/card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import parseLLMJson from '@/utils/jsonParser'
import { callAIAgent } from '@/utils/aiAgent'

// Inject global styles
const globalStyles = `
  @keyframes slideInFromBottom {
    from {
      opacity: 0;
      transform: translateY(20px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes slideInFromTop {
    from {
      opacity: 0;
      transform: translateY(-20px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .animate-in {
    animation: slideInFromBottom 0.3s ease-out forwards;
  }

  .slide-in-from-top {
    animation: slideInFromTop 0.3s ease-out forwards;
  }

  button {
    transition: all 0.2s ease;
  }

  button:active {
    transform: scale(0.98);
  }

  input:focus,
  textarea:focus {
    outline: none;
  }

  button:focus-visible {
    outline: 2px solid #2563eb;
    outline-offset: 2px;
  }

  input:focus-visible,
  textarea:focus-visible {
    outline: 2px solid #2563eb;
    outline-offset: 1px;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  .animate-spin {
    animation: spin 1s linear infinite;
  }
`

if (typeof document !== 'undefined') {
  const style = document.createElement('style')
  style.textContent = globalStyles
  document.head.appendChild(style)
}

const AGENT_ID = '68fcec6b058210757bf63e9b'
const ACCENT_COLOR = '#2563eb' // Professional blue

interface Message {
  id: string
  type: 'user' | 'agent'
  content: string
  sources?: string[]
  timestamp: Date
  metadata?: {
    confidence?: number
    ticket_id?: string
    visitor_email?: string
  }
}

interface NotificationState {
  type: 'success' | 'error' | 'info'
  message: string
  visible: boolean
}

function App() {
  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [inputValue, setInputValue] = useState('')
  const [loading, setLoading] = useState(false)
  const [showEscalationForm, setShowEscalationForm] = useState(false)
  const [escalationData, setEscalationData] = useState({ name: '', email: '', message: '' })
  const [notification, setNotification] = useState<NotificationState>({ type: 'info', message: '', visible: false })
  const scrollRef = useRef<HTMLDivElement>(null)
  const sessionRef = useRef(Math.random().toString(36).substring(7))

  // Auto-scroll to latest message
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages])

  // Auto-hide notification after 4 seconds
  useEffect(() => {
    if (notification.visible) {
      const timer = setTimeout(() => {
        setNotification(prev => ({ ...prev, visible: false }))
      }, 4000)
      return () => clearTimeout(timer)
    }
  }, [notification.visible])

  const showNotification = (type: 'success' | 'error' | 'info', message: string) => {
    setNotification({ type, message, visible: true })
  }

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inputValue.trim() || loading) return

    // Add user message to chat
    const userMessage: Message = {
      id: Math.random().toString(36).substring(7),
      type: 'user',
      content: inputValue,
      timestamp: new Date(),
    }
    setMessages(prev => [...prev, userMessage])
    setInputValue('')
    setLoading(true)

    try {
      const result = await callAIAgent(inputValue, AGENT_ID, {
        session_id: `support-${sessionRef.current}`,
      })

      if (!result.success) {
        throw new Error(result.error || 'Failed to get response')
      }

      // Parse agent response
      let agentResponse: any = result.response

      // Handle both string and JSON responses
      if (typeof agentResponse === 'string') {
        try {
          agentResponse = parseLLMJson(agentResponse, {})
        } catch {
          // If not JSON, treat as plain text
          agentResponse = { message: agentResponse, response_type: 'answer_found' }
        }
      }

      const isEscalated = agentResponse?.response_type === 'escalated' || (agentResponse?.confidence && agentResponse.confidence < 0.7)

      if (isEscalated) {
        // Show escalation form
        setShowEscalationForm(true)
        const agentMessage: Message = {
          id: Math.random().toString(36).substring(7),
          type: 'agent',
          content: agentResponse?.message || "I couldn't find an answer to your question. Let me escalate this to our support team.",
          timestamp: new Date(),
          metadata: {
            confidence: agentResponse?.confidence,
          },
        }
        setMessages(prev => [...prev, agentMessage])
      } else {
        // Show answer with sources
        const agentMessage: Message = {
          id: Math.random().toString(36).substring(7),
          type: 'agent',
          content: agentResponse?.message || 'I found an answer to your question.',
          sources: agentResponse?.sources || agentResponse?.metadata?.sources_used,
          timestamp: new Date(),
          metadata: {
            confidence: agentResponse?.confidence,
          },
        }
        setMessages(prev => [...prev, agentMessage])
        showNotification('success', 'Answer found in knowledge base')
      }
    } catch (error) {
      console.error('Error calling agent:', error)
      const errorMessage: Message = {
        id: Math.random().toString(36).substring(7),
        type: 'agent',
        content: 'Sorry, I encountered an error processing your request. Please try again.',
        timestamp: new Date(),
      }
      setMessages(prev => [...prev, errorMessage])
      showNotification('error', 'Failed to process your question')
    } finally {
      setLoading(false)
    }
  }

  const handleEscalationSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!escalationData.email.trim() || !escalationData.name.trim()) {
      showNotification('error', 'Please fill in name and email')
      return
    }

    // Simulate sending escalation ticket
    const agentMessage: Message = {
      id: Math.random().toString(36).substring(7),
      type: 'agent',
      content: `Thank you for providing your information! We've created ticket #${Math.random().toString(36).substring(2, 9).toUpperCase()} and our support team will reach out to you at ${escalationData.email} within 24 hours.`,
      timestamp: new Date(),
      metadata: {
        ticket_id: Math.random().toString(36).substring(2, 9).toUpperCase(),
        visitor_email: escalationData.email,
      },
    }
    setMessages(prev => [...prev, agentMessage])
    setShowEscalationForm(false)
    setEscalationData({ name: '', email: '', message: '' })
    showNotification('success', 'Ticket submitted successfully!')
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 flex items-center justify-center p-4">
      {/* Demo Content */}
      <div className="max-w-2xl w-full">
        <Card className="p-8 shadow-lg">
          <h1 className="text-3xl font-bold text-slate-900 mb-4">Website Support Widget</h1>
          <p className="text-slate-600 mb-6">
            Click the support button in the bottom right corner to open the chat widget. Ask any questions about our services and we'll help you right away!
          </p>
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <p className="text-sm text-blue-900">
              💡 <strong>Try asking:</strong> "What are your business hours?" or "How do I reset my password?"
            </p>
          </div>
        </Card>
      </div>

      {/* Support Widget */}
      {!isOpen ? (
        <button
          onClick={() => setIsOpen(true)}
          className="fixed bottom-8 right-8 w-16 h-16 rounded-full shadow-2xl hover:shadow-xl transition-all duration-300 transform hover:scale-110 flex items-center justify-center group"
          style={{ backgroundColor: ACCENT_COLOR }}
          aria-label="Open support widget"
        >
          <MessageCircle className="w-8 h-8 text-white" />
          <span className="absolute -top-2 -right-2 w-6 h-6 bg-red-500 text-white text-xs rounded-full flex items-center justify-center font-bold">
            1
          </span>
        </button>
      ) : (
        <div className="fixed bottom-8 right-8 w-full max-w-sm h-96 rounded-2xl shadow-2xl bg-white flex flex-col overflow-hidden border border-slate-200 animate-in slide-in-from-bottom-4 duration-300">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-slate-200" style={{ backgroundColor: ACCENT_COLOR }}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center">
                <MessageCircle className="w-6 h-6 text-white" />
              </div>
              <div>
                <p className="font-semibold text-white text-sm">Support Agent</p>
                <p className="text-white/80 text-xs">Always here to help</p>
              </div>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className="text-white hover:bg-white/20 p-1 rounded-lg transition-colors"
              aria-label="Close widget"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Messages Area */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-4 bg-slate-50 space-y-4 scrollbar-thin scrollbar-thumb-slate-300 scrollbar-track-transparent"
          >
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center">
                <MessageCircle className="w-12 h-12 text-slate-300 mb-3" />
                <p className="text-slate-600 font-medium">How can we help?</p>
                <p className="text-slate-500 text-sm mt-1">Ask us anything about our services</p>
              </div>
            ) : (
              <>
                {messages.map(msg => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.type === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-xs rounded-2xl px-4 py-3 text-sm ${
                        msg.type === 'user'
                          ? 'bg-blue-500 text-white rounded-br-none'
                          : 'bg-white text-slate-900 border border-slate-200 rounded-bl-none shadow-sm'
                      }`}
                    >
                      <p className="leading-relaxed">{msg.content}</p>
                      {msg.sources && msg.sources.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-slate-300 text-xs opacity-75">
                          <p className="font-semibold mb-1">Sources:</p>
                          <ul className="space-y-1">
                            {msg.sources.map((source, idx) => (
                              <li key={idx}>• {source}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {msg.metadata?.ticket_id && (
                        <div className="mt-2 pt-2 border-t border-slate-300 text-xs font-mono opacity-75">
                          Ticket: {msg.metadata.ticket_id}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {loading && (
                  <div className="flex justify-start">
                    <div className="bg-white text-slate-900 rounded-2xl rounded-bl-none px-4 py-3 border border-slate-200 shadow-sm">
                      <div className="flex gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span className="text-sm">Processing your question...</span>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Input Area */}
          {!showEscalationForm ? (
            <form onSubmit={handleSendMessage} className="border-t border-slate-200 p-4 bg-white space-y-2">
              <div className="flex gap-2">
                <Input
                  value={inputValue}
                  onChange={e => setInputValue(e.target.value)}
                  placeholder="Ask a question..."
                  disabled={loading}
                  className="flex-1 text-sm border-slate-300"
                />
                <Button
                  type="submit"
                  disabled={loading || !inputValue.trim()}
                  className="text-white transition-all"
                  style={{
                    backgroundColor: loading || !inputValue.trim() ? '#cbd5e1' : ACCENT_COLOR,
                  }}
                  size="sm"
                >
                  <Send className="w-4 h-4" />
                </Button>
              </div>
              <div className="text-xs text-slate-500 text-center">
                Powered by AI Support
              </div>
            </form>
          ) : (
            <div className="border-t border-slate-200 p-4 bg-white space-y-3 max-h-96 overflow-y-auto">
              <h3 className="font-semibold text-slate-900 text-sm">
                Escalate to Support Team
              </h3>
              <form onSubmit={handleEscalationSubmit} className="space-y-3">
                <Input
                  type="text"
                  placeholder="Your Name"
                  value={escalationData.name}
                  onChange={e => setEscalationData(prev => ({ ...prev, name: e.target.value }))}
                  className="text-sm border-slate-300"
                  disabled={loading}
                />
                <Input
                  type="email"
                  placeholder="Your Email"
                  value={escalationData.email}
                  onChange={e => setEscalationData(prev => ({ ...prev, email: e.target.value }))}
                  className="text-sm border-slate-300"
                  disabled={loading}
                />
                <Textarea
                  placeholder="Additional message (optional)"
                  value={escalationData.message}
                  onChange={e => setEscalationData(prev => ({ ...prev, message: e.target.value }))}
                  className="text-sm border-slate-300 resize-none"
                  rows={3}
                  disabled={loading}
                />
                <div className="flex gap-2">
                  <Button
                    type="submit"
                    disabled={loading}
                    className="flex-1 text-white text-sm"
                    style={{ backgroundColor: ACCENT_COLOR }}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Submitting...
                      </>
                    ) : (
                      'Submit Ticket'
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowEscalationForm(false)}
                    disabled={loading}
                    className="text-sm"
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Notification Banner */}
      {notification.visible && (
        <div className="fixed top-6 left-6 right-6 max-w-sm animate-in slide-in-from-top duration-300">
          <Alert
            className={`border-2 ${
              notification.type === 'success'
                ? 'bg-green-50 border-green-300'
                : notification.type === 'error'
                ? 'bg-red-50 border-red-300'
                : 'bg-blue-50 border-blue-300'
            }`}
          >
            <div className="flex items-start gap-3">
              {notification.type === 'success' ? (
                <CheckCircle2 className={`w-5 h-5 mt-0.5 text-green-600 flex-shrink-0`} />
              ) : notification.type === 'error' ? (
                <AlertCircle className={`w-5 h-5 mt-0.5 text-red-600 flex-shrink-0`} />
              ) : (
                <MessageCircle className={`w-5 h-5 mt-0.5 text-blue-600 flex-shrink-0`} />
              )}
              <AlertDescription
                className={`text-sm font-medium ${
                  notification.type === 'success'
                    ? 'text-green-900'
                    : notification.type === 'error'
                    ? 'text-red-900'
                    : 'text-blue-900'
                }`}
              >
                {notification.message}
              </AlertDescription>
            </div>
          </Alert>
        </div>
      )}

      {/* Escalation Dialog (if needed for mobile optimization) */}
      {showEscalationForm && (
        <Dialog open={showEscalationForm} onOpenChange={setShowEscalationForm}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Submit Support Ticket</DialogTitle>
              <DialogDescription>
                We couldn't find an answer in our knowledge base. Our team will get back to you shortly.
              </DialogDescription>
            </DialogHeader>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}

export default App
