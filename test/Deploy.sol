// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.13;

/// @dev We're using a contract here because libraries cannot have payable functions
contract Deploy {
    function deploy(bytes memory creationCode) public payable returns (address deployedAddress) {
        assembly {
            deployedAddress := create(0, add(creationCode, 0x20), mload(creationCode))
        }

        require(deployedAddress != address(0), "HuffDeployer could not deploy contract");
        return deployedAddress;
    }
}
