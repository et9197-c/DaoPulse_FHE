import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface PulseData {
  id: string;
  name: string;
  pulse: number;
  publicValue1: number;
  publicValue2: number;
  description: string;
  creator: string;
  timestamp: number;
  isVerified: boolean;
  decryptedValue: number;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [pulses, setPulses] = useState<PulseData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingPulse, setCreatingPulse] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending" as const, 
    message: "" 
  });
  const [newPulseData, setNewPulseData] = useState({ name: "", pulse: "", activity: "" });
  const [selectedPulse, setSelectedPulse] = useState<PulseData | null>(null);
  const [decryptedValue, setDecryptedValue] = useState<number | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [showConnectPrompt, setShowConnectPrompt] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [pulseHistory, setPulseHistory] = useState<PulseData[]>([]);
  const [chartData, setChartData] = useState<number[]>([]);

  const { initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting} = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) {
        return;
      }
      
      if (isInitialized) {
        return;
      }
      
      if (fhevmInitializing) {
        return;
      }
      
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        console.error('Failed to initialize FHEVM:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadData();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDataAndContract();
  }, [isConnected]);

  useEffect(() => {
    if (pulses.length > 0) {
      const history = pulses.slice(-5).reverse();
      setPulseHistory(history);
      
      const chart = pulses.slice(-10).map(p => p.publicValue1);
      setChartData(chart);
      
      const totalPages = Math.ceil(pulses.length / 5);
      setTotalPages(totalPages || 1);
    }
  }, [pulses]);

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        console.warn('No contract available');
        setPulses([]);
        return;
      }
      
      const businessIds = await contract.getAllBusinessIds();
      const pulsesList: PulseData[] = [];
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          pulsesList.push({
            id: businessId,
            name: businessData.name,
            pulse: 0,
            publicValue1: Number(businessData.publicValue1) || 0,
            publicValue2: Number(businessData.publicValue2) || 0,
            description: businessData.description,
            creator: businessData.creator,
            timestamp: Number(businessData.timestamp),
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0
          });
        } catch (e) {
          console.error('Error loading business data:', e);
        }
      }
      
      setPulses(pulsesList);
    } catch (e) {
      console.error('Failed to load data from blockchain:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data from blockchain" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setPulses([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Please connect your wallet" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Please wait for FHEVM initialization" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowCreateModal(true);
  };

  const createPulse = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingPulse(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating pulse with FHE..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract with signer");
      
      const pulseValue = parseInt(newPulseData.pulse) || 0;
      const businessId = `pulse-${Date.now()}`;
      
      const encryptedResult = await encrypt(contractAddress, address, pulseValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newPulseData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        parseInt(newPulseData.activity) || 0,
        0,
        "DAO Governance Pulse"
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Waiting for confirmation..." });
      await tx.wait();
      
      setTransactionStatus({ visible: true, status: "success", message: "Pulse created!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      await loadData();
      setShowCreateModal(false);
      setNewPulseData({ name: "", pulse: "", activity: "" });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected transaction") 
        ? "Transaction rejected" 
        : "Submission failed";
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingPulse(false); 
    }
  };

  const handleDecryptClick = async (businessId: string) => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to decrypt" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    return await decryptData(businessId);
  };

  const decryptData = async (businessId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    setIsDecrypting(true);
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(businessId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(businessId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(businessId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying decryption..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      await loadData();
      
      setTransactionStatus({ visible: true, status: "success", message: "Data decrypted!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        await loadData();
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const handleCheckAvailable = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) throw new Error("No contract");
      const available = await contract.isAvailable();
      if (available) {
        setTransactionStatus({ visible: true, status: "success", message: "Contract is available" });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
      }
    } catch (e) {
      setTransactionStatus({ visible: true, status: "error", message: "Check failed" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const filteredPulses = pulses.filter(pulse => 
    pulse.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    pulse.creator.toLowerCase().includes(searchTerm.toLowerCase()) ||
    pulse.description.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const paginatedPulses = filteredPulses.slice((currentPage - 1) * 5, currentPage * 5);

  const getMoodColor = (value: number) => {
    if (value <= 3) return '#ff4444';
    if (value <= 6) return '#ffaa00';
    if (value <= 8) return '#44ff44';
    return '#00aaff';
  };

  const renderChart = () => {
    if (chartData.length === 0) return null;
    
    const maxValue = Math.max(...chartData, 10);
    const barWidth = 100 / chartData.length;
    
    return (
      <div className="chart-container">
        <div className="chart-bars">
          {chartData.map((value, index) => (
            <div 
              key={index} 
              className="chart-bar"
              style={{
                width: `${barWidth}%`,
                height: `${(value / maxValue) * 100}%`,
                backgroundColor: getMoodColor(value)
              }}
            >
              <span className="bar-value">{value}</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="fluid-loader"></div>
      <p>Loading encrypted pulse system...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1 className="logo-title">DaoPulse FHE</h1>
          <div className="logo-subtitle">Confidential Governance Pulse</div>
        </div>
        
        <div className="header-actions">
          <button 
            onClick={handleCheckAvailable}
            className="action-btn neon-btn"
          >
            Check Status
          </button>
          <button 
            onClick={handleCreateClick} 
            className={`action-btn neon-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
            title={!isConnected ? "Connect wallet" : !isInitialized ? "FHEVM initializing" : ""}
          >
            + Submit Pulse
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      {!isConnected && (
        <div className="connection-banner">
          <div className="banner-content">
            <span className="banner-icon">🔐</span>
            <div className="banner-text">
              <strong>Connect Wallet</strong> to initialize FHE and enable confidential voting
            </div>
            <button 
              className="banner-close" 
              onClick={() => setShowConnectPrompt(false)}
            >
              ×
            </button>
          </div>
        </div>
      )}
      
      {showConnectPrompt && (
        <div className="modal-overlay">
          <div className="connect-prompt-modal">
            <div className="modal-header">
              <h2>Connect Wallet Required</h2>
              <button onClick={() => setShowConnectPrompt(false)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="connect-icon">🔐</div>
              <h3>Wallet Connection Required</h3>
              <p>Connect wallet to submit confidential pulses</p>
              
              <div className="connect-steps">
                <div className="step">
                  <div className="step-number">1</div>
                  <div className="step-content">
                    <h4>Connect Wallet</h4>
                    <p>Connect your wallet using button</p>
                  </div>
                </div>
                
                <div className="step">
                  <div className="step-number">2</div>
                  <div className="step-content">
                    <h4>Initialize FHE</h4>
                    <p>FHEVM auto-initializes after connection</p>
                  </div>
                </div>
                
                <div className="step">
                  <div className="step-number">3</div>
                  <div className="step-content">
                    <h4>Submit Pulse</h4>
                    <p>Create encrypted governance pulses</p>
                  </div>
                </div>
              </div>
              
              <div className="wallet-connect-center">
                <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setShowConnectPrompt(false)} className="cancel-btn">Cancel</button>
            </div>
          </div>
        </div>
      )}
      
      <div className="main-content-container">
        <div className="dashboard-section">
          <h2>Governance Dashboard</h2>
          
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-value">{pulses.length}</div>
              <div className="stat-label">Total Pulses</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">{pulses.filter(p => p.isVerified).length}</div>
              <div className="stat-label">Verified</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">
                {pulses.length > 0 
                  ? (pulses.reduce((sum, p) => sum + p.publicValue1, 0) / pulses.length).toFixed(1)
                  : '0.0'
                }
              </div>
              <div className="stat-label">Avg Sentiment</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">{pulseHistory.length}</div>
              <div className="stat-label">Recent</div>
            </div>
          </div>
          
          <div className="chart-section">
            <h3>Sentiment Trend</h3>
            {renderChart()}
          </div>
          
          <div className="history-section">
            <h3>Recent Activity</h3>
            <div className="history-list">
              {pulseHistory.length === 0 ? (
                <div className="no-history">No recent activity</div>
              ) : pulseHistory.map((pulse, index) => (
                <div className="history-item" key={index}>
                  <div className="history-icon" style={{ color: getMoodColor(pulse.publicValue1) }}>
                    ●
                  </div>
                  <div className="history-content">
                    <div className="history-name">{pulse.name}</div>
                    <div className="history-meta">
                      {new Date(pulse.timestamp * 1000).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="history-value" style={{ color: getMoodColor(pulse.publicValue1) }}>
                    {pulse.publicValue1}/10
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        
        <div className="pulses-section">
          <div className="section-header">
            <h2>Governance Pulses</h2>
            <div className="search-box">
              <input 
                type="text" 
                placeholder="Search pulses..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="search-input"
              />
            </div>
            <div className="header-actions">
              <button 
                onClick={loadData} 
                className="refresh-btn neon-btn" 
                disabled={isRefreshing}
              >
                {isRefreshing ? "Refreshing..." : "Refresh"}
              </button>
            </div>
          </div>
          
          {!isConnected && (
            <div className="view-only-notice">
              <div className="notice-icon">👀</div>
              <div className="notice-content">
                <h4>View Only Mode</h4>
                <p>Connect wallet to submit and decrypt pulses</p>
              </div>
            </div>
          )}
          
          <div className="pulses-list">
            {paginatedPulses.length === 0 ? (
              <div className="no-pulses">
                <p>No governance pulses found</p>
                <button 
                  className={`create-btn neon-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
                  onClick={handleCreateClick}
                  title={!isConnected ? "Connect wallet" : !isInitialized ? "FHEVM initializing" : ""}
                >
                  {!isConnected ? "Connect to Submit" : "Submit First Pulse"}
                </button>
              </div>
            ) : paginatedPulses.map((pulse, index) => (
              <div 
                className={`pulse-item ${selectedPulse?.id === pulse.id ? "selected" : ""} ${pulse.isVerified ? "verified" : ""}`} 
                key={index}
                onClick={() => setSelectedPulse(pulse)}
              >
                <div className="pulse-header">
                  <div className="pulse-title">{pulse.name}</div>
                  <div className="pulse-sentiment" style={{ color: getMoodColor(pulse.publicValue1) }}>
                    {pulse.publicValue1}/10
                  </div>
                </div>
                <div className="pulse-meta">
                  <span>Creator: {pulse.creator.substring(0, 6)}...{pulse.creator.substring(38)}</span>
                  <span>Created: {new Date(pulse.timestamp * 1000).toLocaleDateString()}</span>
                </div>
                <div className="pulse-status">
                  Status: {pulse.isVerified ? "✅ Verified" : "🔓 Encrypted"}
                  {pulse.isVerified && pulse.decryptedValue && (
                    <span className="verified-value">Value: {pulse.decryptedValue}</span>
                  )}
                </div>
                <div className="pulse-description">{pulse.description}</div>
              </div>
            ))}
          </div>
          
          {filteredPulses.length > 0 && (
            <div className="pagination">
              <button 
                className="pagination-btn"
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
              >
                Previous
              </button>
              <span className="pagination-info">Page {currentPage} of {totalPages}</span>
              <button 
                className="pagination-btn"
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                disabled={currentPage === totalPages}
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>
      
      {showCreateModal && (
        <ModalCreatePulse 
          onSubmit={createPulse} 
          onClose={() => setShowCreateModal(false)} 
          creating={creatingPulse} 
          pulseData={newPulseData} 
          setPulseData={setNewPulseData}
          isEncrypting={isEncrypting}
        />
      )}
      
      {selectedPulse && (
        <PulseDetailModal 
          pulse={selectedPulse} 
          onClose={() => { 
            setSelectedPulse(null); 
            setDecryptedValue(null); 
          }} 
          decryptedValue={decryptedValue} 
          setDecryptedValue={setDecryptedValue} 
          isDecrypting={isDecrypting || fheIsDecrypting} 
          decryptData={() => handleDecryptClick(selectedPulse.id)}
          isConnected={isConnected}
          isFhevmInitialized={isInitialized && !fhevmInitializing}
        />
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="fluid-spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
    </div>
  );
};

const ModalCreatePulse: React.FC<{
  onSubmit: () => void; 
  onClose: () => void; 
  creating: boolean;
  pulseData: any;
  setPulseData: (data: any) => void;
  isEncrypting: boolean;
}> = ({ onSubmit, onClose, creating, pulseData, setPulseData, isEncrypting }) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    if (name === 'pulse') {
      const intValue = value.replace(/[^\d]/g, '');
      setPulseData({ ...pulseData, [name]: intValue });
    } else {
      setPulseData({ ...pulseData, [name]: value });
    }
  };

  return (
    <div className="modal-overlay">
      <div className="create-pulse-modal">
        <div className="modal-header">
          <h2>Submit Governance Pulse</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="fhe-notice">
            <strong>FHE Encryption</strong>
            <p>Pulse value encrypted with FHE (Integer only)</p>
          </div>
          
          <div className="form-group">
            <label>Pulse Name *</label>
            <input 
              type="text" 
              name="name" 
              value={pulseData.name} 
              onChange={handleChange} 
              placeholder="Enter pulse name..." 
            />
          </div>
          
          <div className="form-group">
            <label>Pulse Value (Integer) *</label>
            <input 
              type="number" 
              name="pulse" 
              value={pulseData.pulse} 
              onChange={handleChange} 
              placeholder="Enter pulse value..." 
              step="1"
              min="0"
            />
            <div className="data-type-label">FHE Encrypted</div>
          </div>
          
          <div className="form-group">
            <label>Sentiment (1-10) *</label>
            <input 
              type="number" 
              min="1" 
              max="10" 
              name="activity" 
              value={pulseData.activity} 
              onChange={handleChange} 
              placeholder="Enter sentiment..." 
            />
            <div className="data-type-label">Public Data</div>
          </div>
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="cancel-btn">Cancel</button>
          <button 
            onClick={onSubmit} 
            disabled={creating || isEncrypting || !pulseData.name || !pulseData.pulse || !pulseData.activity} 
            className="submit-btn neon-btn"
          >
            {creating || isEncrypting ? "Encrypting..." : "Submit Pulse"}
          </button>
        </div>
      </div>
    </div>
  );
};

const PulseDetailModal: React.FC<{
  pulse: PulseData;
  onClose: () => void;
  decryptedValue: number | null;
  setDecryptedValue: (value: number | null) => void;
  isDecrypting: boolean;
  decryptData: () => Promise<number | null>;
  isConnected: boolean;
  isFhevmInitialized: boolean;
}> = ({ pulse, onClose, decryptedValue, setDecryptedValue, isDecrypting, decryptData, isConnected, isFhevmInitialized }) => {
  const handleDecrypt = async () => {
    if (!isConnected) {
      return;
    }
    
    if (!isFhevmInitialized) {
      return;
    }
    
    if (decryptedValue !== null) { 
      setDecryptedValue(null); 
      return; 
    }
    
    const decrypted = await decryptData();
    if (decrypted !== null) {
      setDecryptedValue(decrypted);
    }
  };

  const getMoodColor = (value: number) => {
    if (value <= 3) return '#ff4444';
    if (value <= 6) return '#ffaa00';
    if (value <= 8) return '#44ff44';
    return '#00aaff';
  };

  return (
    <div className="modal-overlay">
      <div className="pulse-detail-modal">
        <div className="modal-header">
          <h2>Pulse Details</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="pulse-info">
            <div className="info-item">
              <span>Name:</span>
              <strong>{pulse.name}</strong>
            </div>
            <div className="info-item">
              <span>Creator:</span>
              <strong>{pulse.creator.substring(0, 6)}...{pulse.creator.substring(38)}</strong>
            </div>
            <div className="info-item">
              <span>Date:</span>
              <strong>{new Date(pulse.timestamp * 1000).toLocaleDateString()}</strong>
            </div>
            <div className="info-item">
              <span>Sentiment:</span>
              <strong style={{ color: getMoodColor(pulse.publicValue1) }}>
                {pulse.publicValue1}/10
              </strong>
            </div>
          </div>
          
          <div className="data-section">
            <h3>Encrypted Pulse Data</h3>
            
            <div className="data-row">
              <div className="data-label">Pulse Value:</div>
              <div className="data-value">
                {pulse.isVerified && pulse.decryptedValue ? 
                  `${pulse.decryptedValue} (Verified)` : 
                  decryptedValue !== null ? 
                  `${decryptedValue} (Decrypted)` : 
                  "🔒 FHE Encrypted"
                }
              </div>
              {!isConnected ? (
                <button 
                  className="decrypt-btn disabled"
                  title="Connect wallet to decrypt"
                >
                  🔐 Connect to Decrypt
                </button>
              ) : !isFhevmInitialized ? (
                <button 
                  className="decrypt-btn disabled"
                  title="FHEVM initializing"
                >
                  ⏳ Initializing...
                </button>
              ) : (
                <button 
                  className={`decrypt-btn ${(pulse.isVerified || decryptedValue !== null) ? 'decrypted' : ''}`}
                  onClick={handleDecrypt} 
                  disabled={isDecrypting}
                >
                  {isDecrypting ? (
                    "🔓 Verifying..."
                  ) : pulse.isVerified ? (
                    "✅ Verified"
                  ) : decryptedValue !== null ? (
                    "🔄 Re-verify"
                  ) : (
                    "🔓 Verify Decryption"
                  )}
                </button>
              )}
            </div>
            
            <div className="fhe-info">
              <div className="fhe-icon">🔐</div>
              <div>
                <strong>FHE Process</strong>
                <p>Data encrypted on-chain. Verify to perform offline decryption.</p>
              </div>
            </div>
          </div>
          
          <div className="pulse-description">
            <h3>Description</h3>
            <p>{pulse.description}</p>
          </div>
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="close-btn">Close</button>
          {!pulse.isVerified && isConnected && isFhevmInitialized && (
            <button 
              onClick={handleDecrypt} 
              disabled={isDecrypting}
              className="verify-btn neon-btn"
            >
              {isDecrypting ? "Verifying..." : "Verify on-chain"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default App;