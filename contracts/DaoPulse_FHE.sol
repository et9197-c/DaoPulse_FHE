pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract DaoPulse_FHE is ZamaEthereumConfig {
    
    // Encrypted sentiment data structure
    struct SentimentData {
        euint32 encryptedSentiment;    // Encrypted sentiment value
        uint256 proposalId;            // Associated proposal ID
        address member;                // DAO member address
        uint256 timestamp;             // Submission timestamp
        bool isVerified;               // Verification status
    }
    
    // Governance proposal structure
    struct Proposal {
        uint256 id;                    // Unique proposal ID
        string description;            // Proposal description
        uint256 startTime;             // Voting start time
        uint256 endTime;               // Voting end time
        bool isActive;                 // Active status
        uint256 totalSentiments;       // Total sentiment submissions
        int32 aggregatedSentiment;     // Aggregated sentiment score
    }
    
    // Mapping for sentiment data by proposal ID
    mapping(uint256 => SentimentData[]) public sentimentData;
    
    // Mapping for proposals by ID
    mapping(uint256 => Proposal) public proposals;
    
    // Array of all proposal IDs
    uint256[] public proposalIds;
    
    // Event for new sentiment submission
    event SentimentSubmitted(uint256 indexed proposalId, address indexed member);
    
    // Event for proposal creation
    event ProposalCreated(uint256 indexed proposalId);
    
    // Event for sentiment aggregation
    event SentimentsAggregated(uint256 indexed proposalId, int32 aggregatedSentiment);
    
    constructor() ZamaEthereumConfig() {
    }
    
    // Create a new governance proposal
    function createProposal(
        uint256 proposalId,
        string calldata description,
        uint256 duration
    ) external {
        require(proposals[proposalId].id == 0, "Proposal already exists");
        
        proposals[proposalId] = Proposal({
            id: proposalId,
            description: description,
            startTime: block.timestamp,
            endTime: block.timestamp + duration,
            isActive: true,
            totalSentiments: 0,
            aggregatedSentiment: 0
        });
        
        proposalIds.push(proposalId);
        
        emit ProposalCreated(proposalId);
    }
    
    // Submit encrypted sentiment for a proposal
    function submitSentiment(
        uint256 proposalId,
        externalEuint32 encryptedSentiment,
        bytes calldata inputProof
    ) external {
        require(proposals[proposalId].id != 0, "Proposal does not exist");
        require(block.timestamp >= proposals[proposalId].startTime, "Voting not started");
        require(block.timestamp <= proposals[proposalId].endTime, "Voting ended");
        
        require(FHE.isInitialized(FHE.fromExternal(encryptedSentiment, inputProof)), "Invalid encrypted input");
        
        sentimentData[proposalId].push(SentimentData({
            encryptedSentiment: FHE.fromExternal(encryptedSentiment, inputProof),
            proposalId: proposalId,
            member: msg.sender,
            timestamp: block.timestamp,
            isVerified: false
        }));
        
        FHE.allowThis(sentimentData[proposalId][sentimentData[proposalId].length - 1].encryptedSentiment);
        FHE.makePubliclyDecryptable(sentimentData[proposalId][sentimentData[proposalId].length - 1].encryptedSentiment);
        
        proposals[proposalId].totalSentiments++;
        
        emit SentimentSubmitted(proposalId, msg.sender);
    }
    
    // Aggregate sentiments for a proposal using FHE
    function aggregateSentiments(uint256 proposalId) external {
        require(proposals[proposalId].id != 0, "Proposal does not exist");
        require(block.timestamp > proposals[proposalId].endTime, "Voting still in progress");
        require(proposals[proposalId].isActive, "Proposal already finalized");
        
        euint32[] memory encryptedSentiments = new euint32[](sentimentData[proposalId].length);
        for (uint i = 0; i < sentimentData[proposalId].length; i++) {
            encryptedSentiments[i] = sentimentData[proposalId][i].encryptedSentiment;
        }
        
        euint32 aggregated = FHE.sum(encryptedSentiments);
        
        // For simplicity, we assume the aggregated value is public
        // In a real implementation, this would require proper decryption
        proposals[proposalId].aggregatedSentiment = int32(uint32(FHE.decode(aggregated)));
        proposals[proposalId].isActive = false;
        
        emit SentimentsAggregated(proposalId, proposals[proposalId].aggregatedSentiment);
    }
    
    // Get all sentiment data for a proposal
    function getSentimentData(uint256 proposalId) external view returns (SentimentData[] memory) {
        require(proposals[proposalId].id != 0, "Proposal does not exist");
        return sentimentData[proposalId];
    }
    
    // Get proposal details
    function getProposal(uint256 proposalId) external view returns (
        uint256 id,
        string memory description,
        uint256 startTime,
        uint256 endTime,
        bool isActive,
        uint256 totalSentiments,
        int32 aggregatedSentiment
    ) {
        require(proposals[proposalId].id != 0, "Proposal does not exist");
        Proposal storage p = proposals[proposalId];
        
        return (
            p.id,
            p.description,
            p.startTime,
            p.endTime,
            p.isActive,
            p.totalSentiments,
            p.aggregatedSentiment
        );
    }
    
    // Get all proposal IDs
    function getAllProposalIds() external view returns (uint256[] memory) {
        return proposalIds;
    }
    
    // Check if contract is available
    function isAvailable() public pure returns (bool) {
        return true;
    }
}