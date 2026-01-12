import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Animated,
} from 'react-native';
import { getDriverCurrentLoad, startDriverLoad } from '../services/driverLoadService';
import { getStoredUser } from '../services/authService';

export default function LoadDetailsScreen({ navigation, route }) {
  const [load, setLoad] = useState(route.params?.driverLoad || null);
  const [loading, setLoading] = useState(!route.params?.driverLoad);
  const [refreshing, setRefreshing] = useState(false);
  const [starting, setStarting] = useState(false);
  
  // Animation
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!load) {
      fetchLoadDetails();
    }
    
    // Start animation
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 400,
      useNativeDriver: true,
    }).start();
  }, []);

  const fetchLoadDetails = async () => {
    try {
      setLoading(true);
      const user = await getStoredUser();
      if (user) {
        const response = await getDriverCurrentLoad(user._id);
        setLoad(response.driverLoad);
      }
    } catch (error) {
      console.error('Error fetching load:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchLoadDetails();
  };

  const handleStartDelivery = async () => {
    if (!load) return;
    
    try {
      setStarting(true);
      await startDriverLoad(load._id);
      // Refresh to get updated status
      await fetchLoadDetails();
    } catch (error) {
      console.error('Error starting delivery:', error);
      alert(error.response?.data?.message || 'Failed to start delivery');
    } finally {
      setStarting(false);
    }
  };

  const formatCurrency = (amount) => {
    return `₹${(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#000000" />
        <Text style={styles.loadingText}>Loading load details...</Text>
      </View>
    );
  }

  // PickList Dropdown Component
  const PickListDropdown = ({ items, formatCurrency }) => {
    const [isExpanded, setIsExpanded] = useState(false);
    
    const totalValue = items.reduce((sum, item) => sum + ((item.sellQty || 0) * (item.mrp || 0)), 0);
    
    return (
      <View style={styles.section}>
        <TouchableOpacity 
          style={styles.dropdownHeader}
          onPress={() => setIsExpanded(!isExpanded)}
        >
          <View style={styles.dropdownHeaderLeft}>
            <Text style={styles.sectionTitle}>📦 Picklist Items ({items.length})</Text>
            <Text style={styles.dropdownSubtitle}>Total: {formatCurrency(totalValue)}</Text>
          </View>
          <Text style={styles.dropdownArrow}>{isExpanded ? '▲' : '▼'}</Text>
        </TouchableOpacity>
        
        {isExpanded && (
          <View style={styles.itemsCard}>
            {items.map((item, idx) => (
              <View key={idx} style={styles.itemRow}>
                <View style={styles.itemIndex}>
                  <Text style={styles.itemIndexText}>{idx + 1}</Text>
                </View>
                <View style={styles.itemDetails}>
                  <Text style={styles.itemName}>{item.itemName}</Text>
                  <Text style={styles.itemMeta}>
                    Qty: <Text style={styles.itemQty}>{item.sellQty || 0}</Text> | MRP: {formatCurrency(item.mrp)}
                  </Text>
                </View>
                <Text style={styles.itemTotal}>
                  {formatCurrency((item.sellQty || 0) * (item.mrp || 0))}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    );
  };

  if (!load) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyIcon}></Text>
        <Text style={styles.emptyText}>No active load found</Text>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Text style={styles.backButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Group manual products by party
  const productsByParty = (load.manualProducts || []).reduce((acc, product) => {
    const partyKey = product.partyName || 'Unknown Party';
    if (!acc[partyKey]) {
      acc[partyKey] = {
        partyType: product.partyType,
        products: []
      };
    }
    acc[partyKey].products.push(product);
    return acc;
  }, {});

  return (
    <Animated.ScrollView
      style={[styles.container, { opacity: fadeAnim }]}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#000000']} />
      }
    >
      {/* Header Card */}
      <View style={styles.headerCard}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.loadNumber}>{load.loadNumber || 'Load'}</Text>
            <Text style={styles.loadDate}>{formatDate(load.scheduledDate || load.loadDate)}</Text>
          </View>
          <View style={[
            styles.statusBadge,
            load.status === 'InProgress' ? styles.statusInProgress : styles.statusAssigned
          ]}>
            <Text style={[
              styles.statusText,
              load.status === 'InProgress' ? styles.statusTextInProgress : styles.statusTextAssigned
            ]}>
              {load.status === 'InProgress' ? 'In Progress' : 'Assigned'}
            </Text>
          </View>
        </View>

        {/* Total Expected Collection - Grand Total */}
        <View style={styles.totalSection}>
          <Text style={styles.totalLabel}>Total Expected Collection</Text>
          <Text style={styles.totalValue}>
            {formatCurrency(
              load.grandTotals?.totalExpectedCollection || 
              load.totalValue || 
              (load.pickListTotals?.totalMrpValue || 0) + 
              (load.manualProductsTotals?.totalValue || 0) + 
              (load.counterSalesTotals?.totalAmount || 0)
            )}
          </Text>
        </View>

        {/* Collection Breakdown */}
        <View style={styles.collectionBreakdown}>
          <View style={styles.breakdownRow}>
            <View style={styles.breakdownItem}>
              <Text style={styles.breakdownLabel}>Picklist</Text>
              <Text style={styles.breakdownValue}>
                {formatCurrency(load.pickListId?.totalCollected || load.pickListTotals?.totalCollected || load.pickListTotals?.totalMrpValue || 0)}
              </Text>
            </View>
            <View style={styles.breakdownItem}>
              <Text style={styles.breakdownLabel}>Manual</Text>
              <Text style={styles.breakdownValue}>
                {formatCurrency(load.manualProductsTotals?.totalValue || 0)}
              </Text>
            </View>
            <View style={styles.breakdownItem}>
              <Text style={styles.breakdownLabel}>Counter</Text>
              <Text style={styles.breakdownValue}>
                {formatCurrency(load.counterSalesTotals?.totalAmount || 0)}
              </Text>
            </View>
          </View>
        </View>

        {/* Start Delivery Button */}
        {load.status === 'Assigned' && (
          <TouchableOpacity
            style={styles.startButton}
            onPress={handleStartDelivery}
            disabled={starting}
          >
            <Text style={styles.startButtonText}>
              {starting ? 'Starting...' : 'Start Delivery'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Picklist Info */}
      {load.pickListId && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Picklist Info</Text>
          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Picklist #:</Text>
              <Text style={styles.infoValue}>{load.pickListId.pickListNumber || 'N/A'}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Vehicle:</Text>
              <Text style={styles.infoValue}>{load.pickListId.vehicleNumber || 'N/A'}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Route:</Text>
              <Text style={styles.infoValue}>{load.pickListId.route || 'N/A'}</Text>
            </View>
            {load.pickListId.salesMan && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Salesman:</Text>
                <Text style={styles.infoValue}>{load.pickListId.salesMan}</Text>
              </View>
            )}
            {/* Expected Collection from PDF - Use totalCollected as primary */}
            {(load.pickListId.totalCollected || load.pickListId.expectedCollection) > 0 && (
              <View style={[styles.infoRow, styles.highlightRow]}>
                <Text style={styles.infoLabel}>Expected Collection:</Text>
                <Text style={[styles.infoValue, styles.moneyValue]}>
                  {formatCurrency(load.pickListId.totalCollected || load.pickListId.expectedCollection)}
                </Text>
              </View>
            )}
            {/* Total Collected from PDF */}
            {load.pickListId.totalCollected > 0 && (
              <View style={[styles.infoRow, styles.highlightRow]}>
                <Text style={styles.infoLabel}>Total Collected:</Text>
                <Text style={[styles.infoValue, styles.moneyGreen]}>
                  {formatCurrency(load.pickListId.totalCollected)}
                </Text>
              </View>
            )}
            {/* Items & Quantities */}
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Total Items:</Text>
              <Text style={styles.infoValue}>
                {load.pickListTotals?.totalItems || load.pickListItems?.length || 0}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Sell Qty:</Text>
              <Text style={styles.infoValue}>{load.pickListTotals?.totalSellQty || 0}</Text>
            </View>
          </View>
        </View>
      )}

      {/* Summary Stats - Value Based */}
      <View style={styles.statsRow}>
        <View style={[styles.statCard, styles.statPicklist]}>
          <Text style={styles.statValue}>
            {formatCurrency(load.pickListId?.totalCollected || load.pickListTotals?.totalCollected || load.pickListTotals?.totalMrpValue || 0)}
          </Text>
          <Text style={styles.statLabel}>Picklist Value</Text>
          <Text style={styles.statSubLabel}>{load.pickListItems?.length || 0} items</Text>
        </View>
        <View style={[styles.statCard, styles.statManual]}>
          <Text style={styles.statValue}>
            {formatCurrency(load.manualProductsTotals?.totalValue || 0)}
          </Text>
          <Text style={styles.statLabel}>Manual Value</Text>
          <Text style={styles.statSubLabel}>{load.manualProducts?.length || 0} products</Text>
        </View>
        <View style={[styles.statCard, styles.statCounter]}>
          <Text style={styles.statValue}>
            {formatCurrency(load.counterSalesTotals?.totalAmount || 0)}
          </Text>
          <Text style={styles.statLabel}>Counter Value</Text>
          <Text style={styles.statSubLabel}>{load.counterSaleOrders?.length || 0} orders</Text>
        </View>
      </View>

      {/* Picklist Items - Collapsible Dropdown */}
      {(load.pickListItems || []).length > 0 && (
        <PickListDropdown 
          items={load.pickListItems} 
          formatCurrency={formatCurrency}
        />
      )}

      {/* Manual Products by Party */}
      {Object.keys(productsByParty).length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Manual Products - Delivery Details</Text>
          
          {Object.entries(productsByParty).map(([partyName, data], partyIdx) => (
            <View key={partyIdx} style={styles.partyCard}>
              <View style={styles.partyHeader}>
                <View style={[
                  styles.partyTypeBadge,
                  data.partyType === 'Wholesaler' ? styles.wholesalerBadge : styles.retailerBadge
                ]}>
                  <Text style={[
                    styles.partyTypeText,
                    data.partyType === 'Wholesaler' ? styles.wholesalerText : styles.retailerText
                  ]}>
                    {data.partyType === 'Wholesaler' ? 'Wholesaler' : 'Retailer'}
                  </Text>
                </View>
                <Text style={styles.partyName}>{partyName}</Text>
              </View>
              
              <View style={styles.partyProducts}>
                {data.products.map((product, prodIdx) => (
                  <View key={prodIdx} style={styles.productRow}>
                    <View style={styles.productInfo}>
                      <Text style={styles.productName}>{product.productName}</Text>
                      {product.productCode && (
                        <Text style={styles.productCode}>Code: {product.productCode}</Text>
                      )}
                    </View>
                    <View style={styles.productQtyPrice}>
                      <Text style={styles.productQty}>×{product.quantity}</Text>
                      <Text style={styles.productPrice}>{formatCurrency(product.mrp)}</Text>
                    </View>
                  </View>
                ))}
              </View>
              
              <View style={styles.partyTotal}>
                <Text style={styles.partyTotalLabel}>Total for {partyName}:</Text>
                <Text style={styles.partyTotalValue}>
                  {formatCurrency(data.products.reduce((sum, p) => sum + (p.quantity * p.mrp), 0))}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Counter Sale Orders */}
      {(load.counterSaleOrders || []).length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Counter Sale Orders ({load.counterSaleOrders.length})</Text>
          
          {load.counterSaleOrders.map((order, idx) => {
            const orderData = order.orderId || order;
            return (
              <View key={idx} style={styles.counterSaleCard}>
                <View style={styles.counterSaleHeader}>
                  <Text style={styles.counterSaleNumber}>
                    {orderData.orderNumber || order.orderNumber || `Order ${idx + 1}`}
                  </Text>
                  <Text style={styles.counterSaleAmount}>
                    {formatCurrency(orderData.totalAmount || order.totalAmount)}
                  </Text>
                </View>
                <View style={styles.counterSaleCustomer}>
                  <Text style={styles.customerIcon}></Text>
                  <Text style={styles.customerName}>
                    {orderData.customerName || order.customerName || 'Walk-in Customer'}
                  </Text>
                </View>
                {orderData.customerPhone && (
                  <Text style={styles.customerPhone}>{orderData.customerPhone}</Text>
                )}
                {orderData.customerAddress && (
                  <Text style={styles.customerAddress}>{orderData.customerAddress}</Text>
                )}
                
                {/* Order Items */}
                {(orderData.items || order.items || []).length > 0 && (
                  <View style={styles.orderItems}>
                    <Text style={styles.orderItemsTitle}>Items:</Text>
                    {(orderData.items || order.items).map((item, itemIdx) => (
                      <View key={itemIdx} style={styles.orderItemRow}>
                        <Text style={styles.orderItemName} numberOfLines={1}>
                          {item.productName || item.name}
                        </Text>
                        <Text style={styles.orderItemQty}>×{item.quantity}</Text>
                        <Text style={styles.orderItemPrice}>
                          {formatCurrency(item.price || item.mrp)}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* Assigned Parties */}
      {(load.assignedParties || []).length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>👥 Assigned Parties ({load.assignedParties.length})</Text>
          <View style={styles.partiesGrid}>
            {load.assignedParties.map((party, idx) => (
              <View key={idx} style={styles.partyChip}>
                <Text style={styles.partyChipText}>
                  {party.partyName || party.partyId?.name || `Party ${idx + 1}`}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Bottom Padding */}
      <View style={{ height: 30 }} />
    </Animated.ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  loadingText: {
    marginTop: 12,
    color: '#666666',
    fontSize: 14,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 20,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 16,
  },
  emptyText: {
    fontSize: 16,
    color: '#666666',
    marginBottom: 20,
  },
  backButton: {
    backgroundColor: '#000000',
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  backButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },

  // Header Card
  headerCard: {
    backgroundColor: '#FFFFFF',
    margin: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#000000',
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  loadNumber: {
    fontSize: 18,
    fontWeight: '700',
    color: '#000000',
  },
  loadDate: {
    fontSize: 13,
    color: '#666666',
    marginTop: 4,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#000000',
  },
  statusAssigned: {
    backgroundColor: '#FFFFFF',
  },
  statusInProgress: {
    backgroundColor: '#F5F5F5',
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#000000',
  },
  statusTextAssigned: {
    color: '#000000',
  },
  statusTextInProgress: {
    color: '#000000',
  },
  totalSection: {
    backgroundColor: '#F5F5F5',
    padding: 16,
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  totalLabel: {
    fontSize: 12,
    color: '#666666',
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  totalValue: {
    fontSize: 26,
    fontWeight: '700',
    color: '#000000',
  },
  
  // Collection Breakdown
  collectionBreakdown: {
    backgroundColor: '#F5F5F5',
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  breakdownItem: {
    flex: 1,
    alignItems: 'center',
  },
  breakdownLabel: {
    fontSize: 10,
    color: '#666666',
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  breakdownValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#000000',
  },
  
  startButton: {
    backgroundColor: '#000000',
    paddingVertical: 14,
    alignItems: 'center',
  },
  startButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },

  // Section
  section: {
    marginHorizontal: 16,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#000000',
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },

  // Info Card
  infoCard: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  infoLabel: {
    fontSize: 13,
    color: '#666666',
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#000000',
  },
  highlightRow: {
    backgroundColor: '#F5F5F5',
    marginHorizontal: -16,
    paddingHorizontal: 16,
    borderBottomColor: '#E0E0E0',
  },
  moneyValue: {
    color: '#000000',
    fontWeight: '700',
  },
  moneyGreen: {
    color: '#000000',
    fontWeight: '700',
  },

  // Stats Row
  statsRow: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 16,
    gap: 8,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  statPicklist: {
    borderColor: '#E0E0E0',
    backgroundColor: '#FFFFFF',
  },
  statManual: {
    borderColor: '#000000',
    backgroundColor: '#FFFFFF',
  },
  statCounter: {
    borderColor: '#E0E0E0',
    backgroundColor: '#FFFFFF',
  },
  statValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#000000',
  },
  statLabel: {
    fontSize: 10,
    color: '#666666',
    marginTop: 4,
    textAlign: 'center',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  statSubLabel: {
    fontSize: 9,
    color: '#999999',
    marginTop: 2,
  },

  // Items Card
  itemsCard: {
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  itemIndex: {
    width: 28,
    height: 28,
    backgroundColor: '#F5F5F5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  itemIndexText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666666',
  },
  itemDetails: {
    flex: 1,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000000',
    marginBottom: 2,
  },
  itemMeta: {
    fontSize: 12,
    color: '#666666',
  },
  itemQty: {
    fontWeight: '700',
    color: '#000000',
  },
  itemTotal: {
    fontSize: 13,
    fontWeight: '700',
    color: '#000000',
  },

  // Party Card (Manual Products)
  partyCard: {
    backgroundColor: '#FFFFFF',
    marginBottom: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  partyHeader: {
    backgroundColor: '#F5F5F5',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  partyTypeBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#000000',
  },
  wholesalerBadge: {
    backgroundColor: '#FFFFFF',
  },
  retailerBadge: {
    backgroundColor: '#FFFFFF',
  },
  partyTypeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#000000',
  },
  wholesalerText: {
    color: '#000000',
  },
  retailerText: {
    color: '#000000',
  },
  partyName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#000000',
  },
  partyProducts: {
    padding: 12,
  },
  productRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  productInfo: {
    flex: 1,
  },
  productName: {
    fontSize: 14,
    fontWeight: '500',
    color: '#000000',
  },
  productCode: {
    fontSize: 11,
    color: '#999999',
  },
  productQtyPrice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  productQty: {
    fontSize: 14,
    fontWeight: '700',
    color: '#000000',
    backgroundColor: '#F5F5F5',
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  productPrice: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000000',
    minWidth: 70,
    textAlign: 'right',
  },
  partyTotal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F5F5F5',
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  partyTotalLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#000000',
  },
  partyTotalValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000000',
  },

  // Counter Sale Card
  counterSaleCard: {
    backgroundColor: '#FFFFFF',
    marginBottom: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  counterSaleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  counterSaleNumber: {
    fontSize: 15,
    fontWeight: '700',
    color: '#000000',
  },
  counterSaleAmount: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000000',
  },
  counterSaleCustomer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  customerIcon: {
    fontSize: 14,
    marginRight: 6,
  },
  customerName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000000',
  },
  customerPhone: {
    fontSize: 13,
    color: '#666666',
    marginLeft: 22,
    marginBottom: 2,
  },
  customerAddress: {
    fontSize: 13,
    color: '#666666',
    marginLeft: 22,
  },
  orderItems: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  orderItemsTitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#666666',
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  orderItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  orderItemName: {
    flex: 1,
    fontSize: 13,
    color: '#000000',
  },
  orderItemQty: {
    fontSize: 13,
    fontWeight: '600',
    color: '#000000',
    marginHorizontal: 10,
  },
  orderItemPrice: {
    fontSize: 13,
    fontWeight: '600',
    color: '#000000',
    minWidth: 60,
    textAlign: 'right',
  },

  // Parties Grid
  partiesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  partyChip: {
    backgroundColor: '#F5F5F5',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  partyChipText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#000000',
  },
  
  // Dropdown styles
  dropdownHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F5F5F5',
    padding: 12,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    marginBottom: 8,
  },
  dropdownHeaderLeft: {
    flex: 1,
  },
  dropdownSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  dropdownArrow: {
    fontSize: 14,
    color: '#64748B',
    marginLeft: 8,
  },
});
